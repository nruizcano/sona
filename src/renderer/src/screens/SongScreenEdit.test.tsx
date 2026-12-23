import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SongSheet } from '@shared/domain/songSheet'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  noAiCost,
  ORIGINAL_SHEET,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith
} from '../test/songSheet'

/** Corregir la ficha (P3; SONA-36, H-032). */

type Songs = Window['sona']['songs']

const PATH = `/library/songs/${SHEET_SONG_ID}`
const LATER = '2026-12-10T09:00:00.000Z'
const USER = { kind: 'user' } as const
const AI = { kind: 'ai', model: 'claude' } as const

/** `window.sona.songs` falso para la ficha, con los canales de corregirla. */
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

function group(name: string): HTMLElement {
  return screen.getByRole('group', { name })
}

function liveRegion(): HTMLElement {
  return within(screen.getByRole('main')).getAllByRole('status').at(-1)!
}

/** La ficha tal como la devuelve `main` tras un cambio de la autora. */
function touched(sheet: SongSheet, changes: Parameters<typeof sheetWith>[1]): SongSheet {
  const next = sheetWith(sheet, changes)
  return { ...next, song: { ...next.song, updatedAt: LATER } }
}

const KEY_F = sheetValue({ tonic: 'F', mode: 'major' })
const TEMPO = sheetValue({ bpm: 97 })
const TIME = sheetValue({ beats: 4, beatType: 4 })
const SHEET = sheetWith(COVER_SHEET, {
  fields: { key: [KEY_F], tempo: [TEMPO], timeSignature: [TIME] },
  sourceFetch: done()
})
const USER_KEY = sheetValue({ tonic: 'D', mode: 'minor' }, { provenance: USER })
const EDITED = touched(SHEET, { fields: { key: [USER_KEY, { ...KEY_F, isSelected: false }] } })

async function openSheet(sheet: SongSheet, overrides: Partial<Songs> = {}, locale?: 'en-GB') {
  const fake = stubSheet(sheet, overrides)
  const rendered = renderWithRouter(PATH, locale ? { locale } : {})
  await screen.findByRole('heading', { level: 1, name: sheet.song.title })
  return { fake, ...rendered }
}

describe('P3 Corregir la ficha (SONA-36)', () => {
  it('edita la tonalidad en línea: pasa a "Editado por mí" y la fuente queda como alternativa (CA1, CA2)', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(EDITED)))
    const { user } = await openSheet(SHEET, { editFieldValue })
    const key = group('Tonalidad')
    const edit = within(key).getByRole('button', { name: 'Editar tonalidad' })
    expect(edit).toHaveTextContent('Editar')

    await user.click(edit)
    const form = within(key).getByRole('form', { name: 'Editar tonalidad' })
    const select = within(form).getByRole('combobox', { name: 'Tonalidad' })
    // Empieza con la tonalidad elegida y el foco en el control.
    expect(select).toHaveValue('F:major')
    expect(select).toHaveFocus()
    // Solo mayores y menores.
    expect(
      within(select)
        .getAllByRole('group')
        .map((g) => g.getAttribute('label'))
    ).toEqual(['Mayores', 'Menores'])
    await expectNoAxeViolations(document.body, { region: true })

    await user.selectOptions(select, 'D:minor')
    await user.click(within(form).getByRole('button', { name: 'Guardar' }))

    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'key',
      value: { tonic: 'D', mode: 'minor' }
    })
    const button = await within(key).findByRole('button', { name: 'Editar tonalidad' })
    expect(button).toHaveFocus()
    expect(within(key).queryByRole('form')).not.toBeInTheDocument()
    expect(within(key).getByText('Re menor')).toBeInTheDocument()
    expect(within(key).getByText('Editado por mí')).toBeInTheDocument()
    // La de la fuente sigue como alternativa y se puede verificar; la mía, no.
    const others = within(key).getByRole('list', { name: 'Otros valores' })
    expect(others).toHaveTextContent('Fa mayor')
    expect(others).toHaveTextContent('GetSongBPM')
    expect(within(key).getAllByRole('button', { name: 'Marcar como verificado' })).toHaveLength(1)
    expect(within(others).getByRole('button', { name: 'Marcar como verificado' })).toBeVisible()
    expect(within(key).getByRole('button', { name: 'Quitar mi edición' })).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Tonalidad: guardado.')
  })

  it('tempo: valida en el campo, no envía y Escape cancela devolviendo el foco', async () => {
    const { fake, user } = await openSheet(SHEET)
    const tempo = group('Tempo')
    await user.click(within(tempo).getByRole('button', { name: 'Editar tempo' }))
    const input = within(tempo).getByRole('textbox', { name: 'Tempo (BPM)' })
    expect(input).toHaveValue('97')
    expect(input).toHaveAccessibleDescription(/el pulso es la negra/)

    await user.clear(input)
    await user.type(input, '500')
    await user.click(within(tempo).getByRole('button', { name: 'Guardar' }))

    expect(fake.editFieldValue).not.toHaveBeenCalled()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/Escribe un número entero del 20 al 400\./)
    expect(input).toHaveFocus()
    await expectNoAxeViolations(document.body, { region: true })

    await user.keyboard('{Escape}')
    expect(within(tempo).queryByRole('form')).not.toBeInTheDocument()
    expect(within(tempo).getByRole('button', { name: 'Editar tempo' })).toHaveFocus()
    expect(within(tempo).getByText('♩ = 97')).toBeInTheDocument()
  })

  it('tempo válido y Cancelar también devuelve el foco', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() =>
      Promise.resolve(
        ok(touched(SHEET, { fields: { tempo: [sheetValue({ bpm: 120 }, { provenance: USER })] } }))
      )
    )
    const { user } = await openSheet(SHEET, { editFieldValue })
    const tempo = group('Tempo')
    await user.click(within(tempo).getByRole('button', { name: 'Editar tempo' }))
    await user.click(within(tempo).getByRole('button', { name: 'Cancelar' }))
    expect(within(tempo).getByRole('button', { name: 'Editar tempo' })).toHaveFocus()

    await user.click(within(tempo).getByRole('button', { name: 'Editar tempo' }))
    const input = within(tempo).getByRole('textbox', { name: 'Tempo (BPM)' })
    await user.clear(input)
    await user.type(input, '120{Enter}')
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'tempo',
      value: { bpm: 120 }
    })
    expect(await within(tempo).findByText('♩ = 120')).toBeInTheDocument()
  })

  it('compás: numerador y denominador', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() =>
      Promise.resolve(
        ok(
          touched(SHEET, {
            fields: { timeSignature: [sheetValue({ beats: 6, beatType: 8 }, { provenance: USER })] }
          })
        )
      )
    )
    const { user } = await openSheet(SHEET, { editFieldValue })
    const time = group('Compás')
    await user.click(within(time).getByRole('button', { name: 'Editar compás' }))
    const beats = within(time).getByRole('textbox', { name: 'Numerador' })
    expect(beats).toHaveFocus()
    await user.clear(beats)
    await user.type(beats, '6')
    await user.selectOptions(within(time).getByRole('combobox', { name: 'Denominador' }), '8')
    await user.click(within(time).getByRole('button', { name: 'Guardar' }))

    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'timeSignature',
      value: { beats: 6, beatType: 8 }
    })
    expect(await within(time).findByText('6/8')).toBeInTheDocument()
  })

  it('un dato vacío se rellena con "Añadir": contexto con párrafos y validación', async () => {
    const text = 'Una canción de despedida.\n\nLa escribió de madrugada.'
    const added = touched(SHEET, {
      fields: {
        'context.about': [
          sheetValue(
            { text, articleTitle: null, description: null, license: null, licenseUrl: null },
            { provenance: USER, locale: 'es' }
          )
        ]
      }
    })
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(added)))
    const { user } = await openSheet(SHEET, { editFieldValue })
    const about = group('De qué trata')
    expect(within(about).getByText('Aún no hay un texto sobre de qué trata.')).toBeInTheDocument()

    const add = within(about).getByRole('button', { name: 'Añadir «De qué trata»' })
    expect(add).toHaveTextContent('Añadir')
    await user.click(add)
    const textarea = within(about).getByRole('textbox', { name: 'De qué trata' })
    expect(textarea).toHaveFocus()
    await user.click(within(about).getByRole('button', { name: 'Guardar' }))
    expect(textarea).toHaveAttribute('aria-invalid', 'true')
    expect(textarea).toHaveAccessibleDescription(/Escribe el texto/)
    expect(editFieldValue).not.toHaveBeenCalled()

    await user.type(
      textarea,
      '  Una canción de despedida.{Enter}{Enter}La escribió de madrugada.  '
    )
    await user.click(within(about).getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'context.about',
      value: { text }
    })
    expect(await within(about).findByText('La escribió de madrugada.')).toBeInTheDocument()
    expect(within(about).getByText('Editado por mí')).toBeInTheDocument()
    expect(within(about).getByRole('button', { name: 'Editar «De qué trata»' })).toHaveFocus()
  })

  it('si el canal falla, lo dice junto a Guardar y el formulario sigue abierto', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(err('INTERNAL')))
    const { user } = await openSheet(SHEET, { editFieldValue })
    const key = group('Tonalidad')
    await user.click(within(key).getByRole('button', { name: 'Editar tonalidad' }))
    await user.click(within(key).getByRole('button', { name: 'Guardar' }))

    const form = within(key).getByRole('form', { name: 'Editar tonalidad' })
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'No se ha podido guardar. Algo ha fallado'
    )
    await expectNoAxeViolations(document.body, { region: true })
    // Al cancelar y volver a abrir, el error ya no está.
    await user.click(within(form).getByRole('button', { name: 'Cancelar' }))
    await user.click(within(key).getByRole('button', { name: 'Editar tonalidad' }))
    expect(within(key).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('"Quitar mi edición" vuelve a la elección automática y el foco va a "Editar"', async () => {
    const removeFieldEdit = vi.fn<Songs['removeFieldEdit']>(() =>
      Promise.resolve(ok(touched(SHEET, {})))
    )
    const { user } = await openSheet(EDITED, { removeFieldEdit })
    const key = group('Tonalidad')
    const remove = within(key).getByRole('button', { name: 'Quitar mi edición' })
    expect(remove).toHaveAccessibleDescription('re menor')

    await user.click(remove)
    expect(removeFieldEdit).toHaveBeenCalledExactlyOnceWith({ songId: SHEET_SONG_ID, field: 'key' })
    await vi.waitFor(() =>
      expect(within(key).getByRole('button', { name: 'Editar tonalidad' })).toHaveFocus()
    )
    expect(within(key).queryByText('Editado por mí')).not.toBeInTheDocument()
    expect(within(key).queryByRole('button', { name: 'Quitar mi edición' })).not.toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Tonalidad: se ha quitado tu edición.')
  })

  it('si no se puede quitar la edición, lo dice junto al valor', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = await openSheet(EDITED, {
      removeFieldEdit: vi.fn(() => Promise.resolve(err('INTERNAL')))
    })
    const key = group('Tonalidad')
    await user.click(within(key).getByRole('button', { name: 'Quitar mi edición' }))
    expect(await within(key).findByRole('alert')).toHaveTextContent(
      'No se ha podido quitar tu edición.'
    )
  })

  describe('verificar sin cambiar el valor (CA3)', () => {
    it('marca y desmarca un valor de una fuente; el foco sigue en el botón y se anuncia', async () => {
      const verified = touched(SHEET, { fields: { key: [{ ...KEY_F, verifiedAt: LATER }] } })
      const setFieldValueVerified = vi
        .fn<Songs['setFieldValueVerified']>()
        .mockResolvedValueOnce(ok(verified))
        .mockResolvedValueOnce(ok(touched(SHEET, {})))
      const { user } = await openSheet(SHEET, { setFieldValueVerified })
      const key = group('Tonalidad')
      const verify = within(key).getByRole('button', { name: 'Marcar como verificado' })
      expect(verify).toHaveAccessibleDescription('fa mayor')

      await user.click(verify)
      expect(setFieldValueVerified).toHaveBeenLastCalledWith({
        songId: SHEET_SONG_ID,
        valueId: KEY_F.id,
        verified: true
      })
      const unverify = await within(key).findByRole('button', { name: 'Quitar verificado' })
      expect(unverify).toHaveFocus()
      // La fuente sigue diciendo de dónde sale, con "Verificado" al lado.
      expect(within(key).getByText('GetSongBPM')).toBeInTheDocument()
      expect(within(key).getByText('Verificado').parentElement).toHaveClass('text-success')
      expect(within(key).getByText('Fa mayor')).toBeInTheDocument()
      expect(liveRegion()).toHaveTextContent('Tonalidad: valor marcado como verificado.')

      await user.click(unverify)
      expect(setFieldValueVerified).toHaveBeenLastCalledWith({
        songId: SHEET_SONG_ID,
        valueId: KEY_F.id,
        verified: false
      })
      expect(
        await within(key).findByRole('button', { name: 'Marcar como verificado' })
      ).toHaveFocus()
      expect(within(key).queryByText('Verificado')).not.toBeInTheDocument()
      expect(liveRegion()).toHaveTextContent(
        'Tonalidad: el valor ya no está marcado como verificado.'
      )
    })

    it('un valor de la IA verificado dice "IA, verificado" (una sola etiqueta)', async () => {
      const aiKey = sheetValue({ tonic: 'G', mode: 'major' }, { provenance: AI })
      const sheet = sheetWith(SHEET, { fields: { key: [aiKey] } })
      const setFieldValueVerified = vi.fn<Songs['setFieldValueVerified']>(() =>
        Promise.resolve(ok(touched(sheet, { fields: { key: [{ ...aiKey, verifiedAt: LATER }] } })))
      )
      const { user } = await openSheet(sheet, { setFieldValueVerified })
      const key = group('Tonalidad')
      expect(within(key).getByText('IA, por verificar')).toBeInTheDocument()

      await user.click(within(key).getByRole('button', { name: 'Marcar como verificado' }))
      expect(await within(key).findByText('IA, verificado')).toBeInTheDocument()
      expect(within(key).queryByText('IA, por verificar')).not.toBeInTheDocument()
      expect(within(key).queryByText('Verificado')).not.toBeInTheDocument()
      await expectNoAxeViolations(document.body, { region: true })
    })

    it('si falla, lo dice junto al valor', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { user } = await openSheet(SHEET, {
        setFieldValueVerified: vi.fn(() => Promise.resolve(err('NOT_FOUND')))
      })
      const key = group('Tonalidad')
      await user.click(within(key).getByRole('button', { name: 'Marcar como verificado' }))
      expect(await within(key).findByRole('alert')).toHaveTextContent(
        'No se ha podido cambiar si este valor está verificado.'
      )
    })
  })

  describe('cabecera', () => {
    it('cover: corrige el título, envía los cuatro datos y propone volver a consultar las fuentes', async () => {
      const renamed = touched(SHEET, {
        song: { ...SHEET.song, title: 'Yesterday (Remastered)', year: null }
      })
      const updateHeader = vi.fn<Songs['updateHeader']>(() => Promise.resolve(ok(renamed)))
      const { user } = await openSheet(SHEET, { updateHeader })
      const edit = screen.getByRole('button', { name: 'Editar título, artista, álbum y año' })

      await user.click(edit)
      const form = screen.getByRole('form', { name: 'Editar título, artista, álbum y año' })
      const title = within(form).getByRole('textbox', { name: 'Título' })
      expect(title).toHaveFocus()
      expect(within(form).getByRole('textbox', { name: 'Artista' })).toHaveValue('The Beatles')
      expect(within(form).getByRole('textbox', { name: 'Álbum (opcional)' })).toHaveValue('Help!')
      const year = within(form).getByRole('textbox', { name: 'Año (opcional)' })
      expect(year).toHaveValue('1965')
      // El <h1> sigue siendo el mismo.
      expect(screen.getByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument()
      await expectNoAxeViolations(document.body, { region: true })

      await user.clear(title)
      await user.type(title, ' Yesterday (Remastered) ')
      await user.clear(year)
      await user.click(within(form).getByRole('button', { name: 'Guardar' }))

      expect(updateHeader).toHaveBeenCalledExactlyOnceWith({
        id: SHEET_SONG_ID,
        title: 'Yesterday (Remastered)',
        artist: 'The Beatles',
        album: 'Help!',
        year: null
      })
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Yesterday (Remastered)' })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Editar título, artista, álbum y año' })
      ).toHaveFocus()
      // Aviso visible (y en la región viva, abajo).
      expect(screen.getAllByText(/Has cambiado el título o el artista/)).toHaveLength(2)
      expect(liveRegion()).toHaveTextContent(
        /Datos de la canción guardados\. Has cambiado el título o el artista/
      )
      expect(
        screen.getAllByRole('button', { name: 'Volver a consultar las fuentes' })
      ).toHaveLength(2)
    })

    it('valida título, artista y año en sus campos', async () => {
      const { fake, user } = await openSheet(SHEET)
      await user.click(screen.getByRole('button', { name: 'Editar título, artista, álbum y año' }))
      const form = screen.getByRole('form', { name: 'Editar título, artista, álbum y año' })
      const title = within(form).getByRole('textbox', { name: 'Título' })
      const artist = within(form).getByRole('textbox', { name: 'Artista' })
      const year = within(form).getByRole('textbox', { name: 'Año (opcional)' })
      await user.clear(title)
      await user.clear(artist)
      await user.clear(year)
      await user.type(year, '65')
      await user.click(within(form).getByRole('button', { name: 'Guardar' }))

      expect(fake.updateHeader).not.toHaveBeenCalled()
      expect(title).toHaveAccessibleDescription('Escribe el título.')
      expect(title).toHaveFocus()
      expect(artist).toHaveAccessibleDescription('Escribe el artista.')
      expect(year).toHaveAttribute('aria-invalid', 'true')
      expect(year).toHaveAccessibleDescription(/cuatro cifras, del 1000 al 9999/)

      await user.keyboard('{Escape}')
      expect(
        screen.getByRole('button', { name: 'Editar título, artista, álbum y año' })
      ).toHaveFocus()
    })

    it('si no se puede guardar, lo dice en el formulario', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { user } = await openSheet(SHEET, {
        updateHeader: vi.fn(() => Promise.resolve(err('INTERNAL')))
      })
      await user.click(screen.getByRole('button', { name: 'Editar título, artista, álbum y año' }))
      await user.click(screen.getByRole('button', { name: 'Guardar' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'No se han podido guardar los datos de la canción.'
      )
    })
  })

  it('composición: sin artista en la cabecera, sin "Quitar mi edición" ni "Marcar como verificado"', async () => {
    const updateHeader = vi.fn<Songs['updateHeader']>(() =>
      Promise.resolve(ok(touched(ORIGINAL_SHEET, { song: { ...ORIGINAL_SHEET.song, year: 2026 } })))
    )
    const { user } = await openSheet(ORIGINAL_SHEET, { updateHeader })
    expect(screen.getByRole('button', { name: 'Editar tonalidad' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quitar mi edición' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar como verificado' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar título, álbum y año' }))
    const form = screen.getByRole('form', { name: 'Editar título, álbum y año' })
    expect(within(form).queryByRole('textbox', { name: 'Artista' })).not.toBeInTheDocument()
    await user.type(within(form).getByRole('textbox', { name: 'Año (opcional)' }), '2026')
    await user.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(updateHeader).toHaveBeenCalledExactlyOnceWith({
      id: SHEET_SONG_ID,
      title: 'Nana para Lucía',
      artist: null,
      album: null,
      year: 2026
    })
    // Una composición no consulta fuentes: no se propone.
    expect(await screen.findByText(/2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Has cambiado el título/)).not.toBeInTheDocument()
  })

  it('en inglés británico', async () => {
    const aiTempo = sheetValue({ bpm: 97 }, { provenance: AI, verifiedAt: LATER })
    const { user } = await openSheet(
      sheetWith(EDITED, { fields: { tempo: [aiTempo] } }),
      {},
      'en-GB'
    )
    expect(screen.getByRole('button', { name: 'Edit key' })).toHaveTextContent('Edit')
    expect(screen.getByRole('button', { name: 'Remove my edit' })).toBeInTheDocument()
    // La tonalidad de la fuente (alternativa) y el compás.
    expect(screen.getAllByRole('button', { name: 'Mark as checked' })).toHaveLength(2)
    expect(screen.getByText('AI, checked')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove checked mark' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Recording on MusicBrainz/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add “What it is about”' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit title, artist, album and year' }))
    const form = screen.getByRole('form', { name: 'Edit title, artist, album and year' })
    expect(within(form).getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(within(form).getByRole('textbox', { name: 'Year (optional)' })).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })
})
