import { act, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { LYRICS_TEXT_MAX_LENGTH, type SongSheet } from '@shared/domain/songSheet'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  failure,
  LRCLIB,
  noAiCost,
  ORIGINAL_SHEET,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith
} from '../test/songSheet'

/** Letra de la ficha: pegarla, editarla o marcarla instrumental (P3; SONA-37, H-034). */

type Songs = Window['sona']['songs']

const PATH = `/library/songs/${SHEET_SONG_ID}`
const LATER = '2026-12-10T09:00:00.000Z'
const USER = { kind: 'user' } as const

function stubSheet(sheet: SongSheet, overrides: Partial<Songs> = {}) {
  const listeners = new Set<(sheet: SongSheet) => void>()
  const songs = {
    getSheet: vi.fn<Songs['getSheet']>(() => Promise.resolve(ok(sheet))),
    fetchSheetFacts: vi.fn<Songs['fetchSheetFacts']>(() => new Promise(() => undefined)),
    selectFieldValue: vi.fn<Songs['selectFieldValue']>(),
    editFieldValue: vi.fn<Songs['editFieldValue']>(),
    removeFieldEdit: vi.fn<Songs['removeFieldEdit']>(),
    setFieldValueVerified: vi.fn<Songs['setFieldValueVerified']>(),
    updateHeader: vi.fn<Songs['updateHeader']>(),
    onSheetChanged: vi.fn<Songs['onSheetChanged']>((listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }),
    ...overrides
  }
  const list = () => Promise.resolve(ok({ songs: [] }))
  vi.stubGlobal(
    'sona',
    createSonaMock({ songs: { getAiCost: noAiCost, ...songs, list }, ai: aiChannels() })
  )
  return {
    ...songs,
    emit: (next: SongSheet) => act(() => listeners.forEach((listener) => listener(next)))
  }
}

function lyricsSection(): HTMLElement {
  return screen.getByRole('region', { name: /^(Letra|Lyrics)$/ })
}

function liveRegion(): HTMLElement {
  return within(screen.getByRole('main')).getAllByRole('status').at(-1)!
}

function touched(sheet: SongSheet, changes: Parameters<typeof sheetWith>[1]): SongSheet {
  const next = sheetWith(sheet, changes)
  return { ...next, song: { ...next.song, updatedAt: LATER } }
}

async function openSheet(sheet: SongSheet, overrides: Partial<Songs> = {}, locale?: 'en-GB') {
  const fake = stubSheet(sheet, overrides)
  const rendered = renderWithRouter(PATH, locale ? { locale } : {})
  await screen.findByRole('heading', { level: 1, name: sheet.song.title })
  return { fake, ...rendered }
}

const NOT_FOUND = sheetWith(COVER_SHEET, { sourceFetch: done([failure('LRCLIB', 'NOT_FOUND')]) })
const LRCLIB_LYRICS = sheetValue(
  { plain: 'Yesterday\nAll my troubles seemed so far away', synced: null, instrumental: false },
  { provenance: LRCLIB }
)
const WITH_LRCLIB = sheetWith(COVER_SHEET, {
  fields: { lyrics: [LRCLIB_LYRICS] },
  sourceFetch: done()
})
const MINE =
  'Yesterday\nAll my troubles seemed so far away\nNow it looks as though they’re here to stay'
const USER_LYRICS = sheetValue(
  { plain: MINE, synced: null, instrumental: false },
  { provenance: USER }
)
const EDITED = touched(WITH_LRCLIB, {
  fields: { lyrics: [USER_LYRICS, { ...LRCLIB_LYRICS, isSelected: false }] }
})

describe('P3 Letra (SONA-37, H-034)', () => {
  it('sin letra en LRCLIB: "No encontrada: pégala aquí" y se pega (CA1)', async () => {
    const pasted = touched(NOT_FOUND, { fields: { lyrics: [USER_LYRICS] } })
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(pasted)))
    const { user } = await openSheet(NOT_FOUND, { editFieldValue })
    const lyrics = lyricsSection()
    expect(within(lyrics).getByText('No encontrada: pégala aquí.')).toBeInTheDocument()
    const paste = within(lyrics).getByRole('button', { name: 'Pegar la letra' })
    expect(paste).toHaveTextContent('Pegar la letra')

    await user.click(paste)
    const form = within(lyrics).getByRole('form', { name: 'Editar letra' })
    const textarea = within(form).getByRole('textbox', { name: 'Letra' })
    expect(textarea).toHaveFocus()
    expect(textarea).toHaveValue('')
    expect(textarea).toHaveAccessibleDescription(/Pega la letra tal como la tengas/)
    expect(textarea).not.toHaveClass('overflow-hidden')
    expect(textarea).not.toHaveAttribute('lang')
    expect(
      within(form).getByRole('checkbox', { name: 'Esta canción no tiene letra (instrumental)' })
    ).not.toBeChecked()

    // Vacía: dice qué hacer, no envía y el foco vuelve a la letra.
    await user.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).not.toHaveBeenCalled()
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea).toHaveAccessibleDescription(/Pega la letra, marca que es instrumental/)
    expect(textarea).toHaveFocus()
    await expectNoAxeViolations(document.body, { region: true })

    // Pegada desde Windows (CRLF): el propio `<textarea>` deja LF; el resto lo normaliza main.
    await user.paste(MINE.replaceAll('\n', '\r\n'))
    await user.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })

    const edit = await within(lyrics).findByRole('button', { name: 'Editar letra' })
    expect(edit).toHaveFocus()
    expect(edit).toHaveTextContent('Editar')
    expect(within(lyrics).getByText(/Now it looks as though/)).toBeInTheDocument()
    expect(within(lyrics).getByText('Editado por mí')).toBeInTheDocument()
    // La mía no se verifica (ya es mía); se puede quitar.
    expect(
      within(lyrics).queryByRole('button', { name: 'Marcar como verificado' })
    ).not.toBeInTheDocument()
    expect(within(lyrics).getByRole('button', { name: 'Quitar mi edición' })).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Letra: guardado.')
    // Sin idioma: la letra no lleva `lang`.
    expect(lyrics.querySelector('[lang]')).toBeNull()
  })

  it('los tabuladores se envían tal cual (los convierte main) y no dan error', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() =>
      Promise.resolve(ok(touched(NOT_FOUND, { fields: { lyrics: [USER_LYRICS] } })))
    )
    const { user } = await openSheet(NOT_FOUND, { editFieldValue })
    await user.click(screen.getByRole('button', { name: 'Pegar la letra' }))
    await user.paste('Verso\tuno\n\tVerso dos')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'lyrics',
      value: { instrumental: false, text: 'Verso\tuno\n\tVerso dos' }
    })
  })

  it('edita la de LRCLIB: empieza con su texto y LRCLIB queda en "Otros valores"', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(EDITED)))
    const { user } = await openSheet(WITH_LRCLIB, { editFieldValue })
    const lyrics = lyricsSection()
    await user.click(within(lyrics).getByRole('button', { name: 'Editar letra' }))
    const textarea = within(lyrics).getByRole('textbox', { name: 'Letra' })
    expect(textarea).toHaveValue('Yesterday\nAll my troubles seemed so far away')
    expect(textarea).toHaveFocus()

    await user.clear(textarea)
    await user.paste(MINE)
    await user.click(within(lyrics).getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })
    expect(await within(lyrics).findByText('Editado por mí')).toBeInTheDocument()
    const others = within(lyrics).getByRole('list', { name: 'Otros valores' })
    expect(others).toHaveTextContent('LRCLIB')
    // Solo la de LRCLIB se puede verificar.
    expect(within(lyrics).getAllByRole('button', { name: 'Marcar como verificado' })).toEqual([
      within(others).getByRole('button', { name: 'Marcar como verificado' })
    ])
    expect(within(lyrics).getByRole('button', { name: 'Quitar mi edición' })).toBeInTheDocument()
  })

  it('verifica la de LRCLIB sin cambiarla', async () => {
    const verified = touched(WITH_LRCLIB, {
      fields: { lyrics: [{ ...LRCLIB_LYRICS, verifiedAt: LATER }] }
    })
    const setFieldValueVerified = vi.fn<Songs['setFieldValueVerified']>(() =>
      Promise.resolve(ok(verified))
    )
    const { user } = await openSheet(WITH_LRCLIB, { setFieldValueVerified })
    const lyrics = lyricsSection()
    await user.click(within(lyrics).getByRole('button', { name: 'Marcar como verificado' }))
    expect(setFieldValueVerified).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      valueId: LRCLIB_LYRICS.id,
      verified: true
    })
    expect(await within(lyrics).findByRole('button', { name: 'Quitar verificado' })).toHaveFocus()
    expect(liveRegion()).toHaveTextContent('Letra: valor marcado como verificado.')
  })

  it('instrumental: la casilla oculta la letra y envía { instrumental: true }', async () => {
    const instrumental = touched(WITH_LRCLIB, {
      fields: {
        lyrics: [
          sheetValue({ plain: null, synced: null, instrumental: true }, { provenance: USER }),
          { ...LRCLIB_LYRICS, isSelected: false }
        ]
      }
    })
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(instrumental)))
    const { user } = await openSheet(WITH_LRCLIB, { editFieldValue })
    const lyrics = lyricsSection()
    await user.click(within(lyrics).getByRole('button', { name: 'Editar letra' }))
    const checkbox = within(lyrics).getByRole('checkbox', {
      name: 'Esta canción no tiene letra (instrumental)'
    })
    await user.click(checkbox)
    expect(within(lyrics).queryByRole('textbox')).not.toBeInTheDocument()
    expect(checkbox).toHaveFocus()
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(within(lyrics).getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'lyrics',
      value: { instrumental: true }
    })
    expect(
      await within(lyrics).findByText('Es una canción instrumental: no tiene letra.')
    ).toBeInTheDocument()
    expect(within(lyrics).getByText('Editado por mí')).toBeInTheDocument()

    // Al volver a editar, la casilla está marcada y tiene el foco.
    await user.click(within(lyrics).getByRole('button', { name: 'Editar letra' }))
    expect(within(lyrics).getByRole('checkbox')).toBeChecked()
    expect(within(lyrics).getByRole('checkbox')).toHaveFocus()
  })

  it('"Quitar mi edición" vuelve a la de LRCLIB y el foco va a "Editar letra"', async () => {
    const removeFieldEdit = vi.fn<Songs['removeFieldEdit']>(() =>
      Promise.resolve(ok(touched(WITH_LRCLIB, {})))
    )
    const { user } = await openSheet(EDITED, { removeFieldEdit })
    const lyrics = lyricsSection()
    await user.click(within(lyrics).getByRole('button', { name: 'Quitar mi edición' }))
    expect(removeFieldEdit).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'lyrics'
    })
    await vi.waitFor(() =>
      expect(within(lyrics).getByRole('button', { name: 'Editar letra' })).toHaveFocus()
    )
    expect(within(lyrics).queryByText('Editado por mí')).not.toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Letra: se ha quitado tu edición.')
  })

  it('avisa al acercarse al límite y no envía si lo pasa', async () => {
    const { fake, user } = await openSheet(NOT_FOUND)
    await user.click(screen.getByRole('button', { name: 'Pegar la letra' }))
    const textarea = screen.getByRole('textbox', { name: 'Letra' })
    expect(textarea).not.toHaveAccessibleDescription(/Quedan/)

    fireEvent.change(textarea, { target: { value: 'a'.repeat(LYRICS_TEXT_MAX_LENGTH - 5000) } })
    expect(textarea).toHaveAccessibleDescription(/Quedan 5000 caracteres de 50\.000\./)

    fireEvent.change(textarea, { target: { value: 'a'.repeat(LYRICS_TEXT_MAX_LENGTH + 2) } })
    expect(textarea).toHaveAccessibleDescription(/Sobran 2 caracteres: el máximo es 50\.000\./)
    // Sin `maxLength`: no se corta lo pegado.
    expect(textarea).not.toHaveAttribute('maxlength')

    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(fake.editFieldValue).not.toHaveBeenCalled()
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea).toHaveAccessibleDescription(
      /La letra puede tener como mucho 50\.000 caracteres\. Acórtala\./
    )
    expect(textarea).toHaveFocus()
  })

  it('si el canal falla, lo dice y el formulario sigue abierto con la letra', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(err('INTERNAL')))
    const { user } = await openSheet(NOT_FOUND, { editFieldValue })
    const lyrics = lyricsSection()
    await user.click(within(lyrics).getByRole('button', { name: 'Pegar la letra' }))
    await user.paste(MINE)
    await user.click(within(lyrics).getByRole('button', { name: 'Guardar' }))

    const form = within(lyrics).getByRole('form', { name: 'Editar letra' })
    expect(await within(form).findByRole('alert')).toHaveTextContent('No se ha podido guardar.')
    expect(within(form).getByRole('textbox', { name: 'Letra' })).toHaveValue(MINE)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('Escape cancela y el foco vuelve a "Pegar la letra"', async () => {
    const { fake, user } = await openSheet(NOT_FOUND)
    await user.click(screen.getByRole('button', { name: 'Pegar la letra' }))
    await user.paste('algo')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pegar la letra' })).toHaveFocus()
    expect(fake.editFieldValue).not.toHaveBeenCalled()
  })

  it('composición: "Pegar la letra" sin "No encontrada" ni "Quitar mi edición"', async () => {
    const { user } = await openSheet(ORIGINAL_SHEET)
    const lyrics = lyricsSection()
    expect(within(lyrics).getByText('Aún no hay letra de esta canción.')).toBeInTheDocument()
    expect(within(lyrics).queryByText(/No encontrada/)).not.toBeInTheDocument()
    expect(within(lyrics).getByRole('button', { name: 'Pegar la letra' })).toBeInTheDocument()
    await user.click(within(lyrics).getByRole('button', { name: 'Pegar la letra' }))
    expect(within(lyrics).getByRole('textbox', { name: 'Letra' })).toHaveFocus()
  })

  it('composición con letra: sin "Quitar mi edición" (se quedaría vacía)', async () => {
    await openSheet(sheetWith(ORIGINAL_SHEET, { fields: { lyrics: [USER_LYRICS] } }))
    const lyrics = lyricsSection()
    expect(within(lyrics).getByRole('button', { name: 'Editar letra' })).toBeInTheDocument()
    expect(
      within(lyrics).queryByRole('button', { name: 'Quitar mi edición' })
    ).not.toBeInTheDocument()
  })

  it('ni con letra pegada ni de LRCLIB se ofrece copiar, compartir ni exportar (CA2)', async () => {
    await openSheet(EDITED)
    const lyrics = lyricsSection()
    const names = within(lyrics)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(names.join(' ')).not.toMatch(/copiar|compartir|exportar|descargar|imprimir/i)
    expect(within(lyrics).getAllByRole('button')).toEqual([
      within(lyrics).getByRole('button', { name: 'Editar letra' }),
      within(lyrics).getByRole('button', { name: 'Quitar mi edición' }),
      within(lyrics).getByRole('button', { name: 'Usar este valor' }),
      within(lyrics).getByRole('button', { name: 'Marcar como verificado' })
    ])
    expect(within(lyrics).queryByRole('link', { name: /compartir|exportar|descargar/i })).toBeNull()
  })

  it('en inglés británico', async () => {
    const { user } = await openSheet(NOT_FOUND, {}, 'en-GB')
    const lyrics = lyricsSection()
    expect(within(lyrics).getByText('Not found: paste them here.')).toBeInTheDocument()
    await user.click(within(lyrics).getByRole('button', { name: 'Paste the lyrics' }))
    const form = within(lyrics).getByRole('form', { name: 'Edit lyrics' })
    expect(within(form).getByRole('textbox', { name: 'Lyrics' })).toHaveFocus()
    expect(
      within(form).getByRole('checkbox', { name: 'This song has no lyrics (instrumental)' })
    ).toBeInTheDocument()
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    expect(within(form).getByRole('textbox', { name: 'Lyrics' })).toHaveAccessibleDescription(
      /Paste the lyrics, mark the song as instrumental/
    )
    await expectNoAxeViolations(document.body, { region: true })
  })
})
