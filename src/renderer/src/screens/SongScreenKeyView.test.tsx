import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LibraryArrangement } from '@shared/domain/library'
import type { ChordsValue } from '@shared/domain/songFacts'
import type { SongSheet } from '@shared/domain/songSheet'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import type { RenderWithProvidersOptions } from '../test/render'
import { renderWithRouter } from '../test/router'
import { createSonaMock, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  noAiCost,
  ORIGINAL_SHEET,
  OTHER_SONG_ID,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith
} from '../test/songSheet'

/** Ámbito de la melodía y «Ver en» (P3; SONA-39, H-037 y H-038). */

type Songs = Window['sona']['songs']

const AI = { kind: 'ai', model: 'claude' } as const
const CHORDS: ChordsValue = {
  sections: [
    {
      type: 'verse',
      occurrence: 1,
      key: null,
      progression: '| F . C/E . | N.C. | % |',
      confidence: 'high'
    },
    {
      type: 'bridge',
      occurrence: 1,
      key: { tonic: 'Ab', mode: 'major' },
      progression: '| Ab |',
      confidence: 'low'
    }
  ]
}
const OTHER_CHORDS: ChordsValue = {
  sections: [
    { type: 'verse', occurrence: 1, key: null, progression: '| Bb |', confidence: 'medium' }
  ]
}

/** En fa mayor, con acordes y ámbito (la3 – mi5) de la IA y otro valor de cada uno. */
const SHEET = sheetWith(COVER_SHEET, {
  fields: {
    key: [sheetValue({ tonic: 'F', mode: 'major' })],
    chords: [
      sheetValue(CHORDS, { provenance: AI }),
      sheetValue(OTHER_CHORDS, { provenance: { kind: 'user' }, isSelected: false })
    ],
    melodyRange: [
      sheetValue({ lowest: 57, highest: 76 }, { provenance: AI }),
      sheetValue({ lowest: 60, highest: 72 }, { provenance: { kind: 'user' }, isSelected: false })
    ]
  },
  sourceFetch: done()
})

function arrangement(
  name: string,
  key: LibraryArrangement['key'],
  id = '7d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b'
): LibraryArrangement {
  return { id, name, origin: 'created', key, updatedAt: '2026-12-01T10:00:00.000Z' }
}

async function openSheet(sheet: SongSheet, options: RenderWithProvidersOptions = {}) {
  let listener: Parameters<Songs['onSheetChanged']>[0] | undefined
  const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(sheet)))
  const songs = {
    getSheet: ({ id }: { id: string }) =>
      Promise.resolve(ok({ ...sheet, song: { ...sheet.song, id } })),
    onSheetChanged: (callback: Parameters<Songs['onSheetChanged']>[0]) => {
      listener = callback
      return () => undefined
    },
    getAiCost: noAiCost,
    editFieldValue
  }
  vi.stubGlobal('sona', createSonaMock({ songs, ai: aiChannels() }))
  const rendered = renderWithRouter(`/library/songs/${SHEET_SONG_ID}`, options)
  await screen.findByRole('heading', { level: 1, name: sheet.song.title })
  return {
    ...rendered,
    editFieldValue,
    emit: (next: SongSheet) => act(() => listener?.(next))
  }
}

const section = (name: string): HTMLElement => screen.getByRole('region', { name })
const chords = (): HTMLElement => section('Estructura y acordes')
const range = (): HTMLElement => section('Ámbito de la melodía')
const selector = (): HTMLElement => screen.getByRole('combobox', { name: 'Ver en' })
/** El aviso que se ve (la región viva dice lo mismo). */
const notice = (text: string | RegExp): HTMLElement =>
  screen.getByText(text, { selector: 'p:not([role]), p:not([role]) *' })
const liveRegion = (): HTMLElement =>
  within(screen.getByRole('main')).getAllByRole('status').at(-1)!

describe('P3 Ver en (H-038)', () => {
  it('transporta los acordes y el ámbito, con aviso, anuncio y vuelta a la original', async () => {
    const { user, editFieldValue } = await openSheet(SHEET)
    expect(selector()).toHaveValue('original')
    expect(selector()).toHaveAccessibleDescription(/Los datos guardados siguen en la tonalidad/)
    expect(within(selector()).getAllByRole('option')).toHaveLength(15)
    expect(within(chords()).getByText('| F . C/E .')).toBeInTheDocument()
    expect(range()).toHaveTextContent('la3 – mi5 (una 12.ª)')
    expect(screen.queryByText(/^Vista en/)).not.toBeInTheDocument()

    await user.selectOptions(selector(), 'Re mayor')

    expect(notice('Vista en re mayor; original en fa mayor.')).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Vista en re mayor; original en fa mayor.')
    expect(within(chords()).getByText('| D . A/C♯ .')).toBeInTheDocument()
    expect(within(chords()).getByText('| N.C.')).toBeInTheDocument()
    expect(within(chords()).getByText('| % |')).toBeInTheDocument()
    expect(chords()).toHaveTextContent('Transportado a re mayor.')
    // La sección que modula, el mismo intervalo; y el otro valor también.
    expect(chords()).toHaveTextContent('Tonalidad de esta sección: Fa mayor')
    expect(within(chords()).getByText('| G |')).toBeInTheDocument()
    expect(range()).toHaveTextContent('fa♯3 – do♯5 (una 12.ª)')
    expect(range()).toHaveTextContent('la3 – la4 (una octava)')
    // La tonalidad original es la de siempre, y no se ha guardado nada.
    expect(section('Datos musicales')).toHaveTextContent('Fa mayor')
    expect(editFieldValue).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('button', { name: 'Volver a la original' }))
    expect(selector()).toHaveFocus()
    expect(selector()).toHaveValue('original')
    expect(liveRegion()).toHaveTextContent('Vista en la tonalidad original, fa mayor.')
    expect(within(chords()).getByText('| F . C/E .')).toBeInTheDocument()
    expect(screen.queryByText(/^Transportado/)).not.toBeInTheDocument()
  })

  it('se llega con el tabulador y el foco no se mueve al cambiar; se lee en forma larga', async () => {
    const { user } = await openSheet(SHEET)
    for (let presses = 0; presses < 60 && document.activeElement !== selector(); presses += 1) {
      await user.tab()
    }
    expect(selector()).toHaveFocus()
    expect(
      within(selector()).getByRole('option', { name: 'do sostenido mayor' })
    ).toHaveTextContent('Do♯ mayor')
    // jsdom no cambia un `<select>` con las flechas: se elige la opción con el foco puesto.
    await user.selectOptions(selector(), 'key:C#:major')
    expect(selector()).toHaveFocus()
    expect(liveRegion()).toHaveTextContent('Vista en do sostenido mayor; original en fa mayor.')
    expect(notice('Vista en do♯ mayor; original en fa mayor.')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    // Tras el selector, el botón de volver, que funciona con el teclado.
    await user.tab()
    expect(screen.getByRole('button', { name: 'Volver a la original' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(selector()).toHaveFocus()
    expect(selector()).toHaveValue('original')
  })

  it('sin tonalidad original no se puede usar, y dice por qué', async () => {
    await openSheet(sheetWith(SHEET, { fields: { key: [] } }))
    expect(selector()).toBeDisabled()
    expect(selector()).toHaveAccessibleDescription(/añade antes la tonalidad original/)
    expect(range()).toHaveTextContent('la3 – mi5 (una 12.ª)')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('ofrece la tonalidad de cada arreglo; en otro modo avisa y no transporta', async () => {
    const sheet = sheetWith(SHEET, {
      arrangements: [
        arrangement('Boda', { tonic: 'Eb', mode: 'major' }),
        arrangement(
          'Triste',
          { tonic: 'D', mode: 'minor' },
          '8d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b'
        ),
        arrangement('Borrador', null, '9d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b')
      ]
    })
    const { user } = await openSheet(sheet)
    expect(
      within(selector()).getByRole('option', { name: 'Borrador (sin tonalidad)' })
    ).toBeDisabled()

    await user.selectOptions(selector(), 'Boda (mi♭ mayor)')
    expect(within(chords()).getByText('| E♭ . B♭/D .')).toBeInTheDocument()

    await user.selectOptions(selector(), 'Triste (re menor)')
    expect(within(chords()).getByText('| F . C/E .')).toBeInTheDocument()
    expect(notice(/^«Triste» está en re menor y la canción, en fa mayor/)).toBeVisible()
    expect(liveRegion()).toHaveTextContent('«Triste» está en re menor')
    expect(screen.queryByText(/^Transportado/)).not.toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si cambia la tonalidad original, se transporta desde la nueva o se vuelve a ella', async () => {
    const { user, emit } = await openSheet(SHEET)
    await user.selectOptions(selector(), 'Re mayor')
    const withKey = (tonic: string, mode: 'major' | 'minor') =>
      sheetWith(SHEET, { fields: { key: [sheetValue({ tonic, mode })] } })

    emit(withKey('G', 'major'))
    expect(notice('Vista en re mayor; original en sol mayor.')).toBeInTheDocument()
    expect(within(chords()).getByText('| C . G/B .')).toBeInTheDocument()

    expect(liveRegion()).toHaveTextContent('Vista en re mayor; original en sol mayor.')

    // Otro modo: la elección ya no vale, y no reaparece al volver a mayor.
    emit(withKey('G', 'minor'))
    expect(selector()).toHaveValue('original')
    expect(within(chords()).getByText('| F . C/E .')).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Vista en la tonalidad original, sol menor.')
    emit(withKey('F', 'major'))
    expect(selector()).toHaveValue('original')
    expect(screen.queryByRole('button', { name: 'Volver a la original' })).not.toBeInTheDocument()
  })

  it('al cambiar de canción se empieza en la original', async () => {
    const { user, router } = await openSheet(SHEET)
    const path = (id: string): string => `/library/songs/${id}`
    await user.selectOptions(selector(), 'Re mayor')
    await act(() => router.navigate(path(OTHER_SONG_ID)))
    expect(await screen.findByRole('combobox', { name: 'Ver en' })).toHaveValue('original')
    // Las dos fichas ya están en memoria: no se pasa por «Cargando».
    await user.selectOptions(selector(), 'Re mayor')
    await act(() => router.navigate(path(SHEET_SONG_ID)))
    expect(await screen.findByRole('combobox', { name: 'Ver en' })).toHaveValue('original')
  })

  it('unos acordes que no se entienden se ven tal cual y se dice que no están transportados', async () => {
    const broken: ChordsValue = {
      sections: [
        { type: 'verse', occurrence: 1, key: null, progression: '| F | ??? |', confidence: null }
      ]
    }
    const { user } = await openSheet(sheetWith(SHEET, { fields: { chords: [sheetValue(broken)] } }))
    await user.selectOptions(selector(), 'Re mayor')
    expect(within(chords()).getByText('| F | ??? |')).toBeInTheDocument()
    expect(chords()).toHaveTextContent('Sona no ha podido transportar estos acordes')
  })

  it('el editor de acordes edita los originales y lo dice', async () => {
    const { user } = await openSheet(SHEET)
    await user.selectOptions(selector(), 'Re mayor')
    await user.click(screen.getByRole('button', { name: 'Editar acordes' }))
    const field = within(screen.getByRole('group', { name: 'Estrofa' })).getByRole('textbox')
    expect(field).toHaveValue('| F . C/E . | N.C. | % |')
    expect(field).toHaveAccessibleDescription(
      /Estás viendo la ficha en re mayor, pero aquí se edita siempre en la tonalidad original, fa mayor/
    )
    expect(within(chords()).queryByText(/^Transportado/)).not.toBeInTheDocument()
  })

  it('en inglés', async () => {
    const { user } = await openSheet(SHEET, { locale: 'en-GB' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'View in' }), 'key:Eb:major')
    expect(screen.getByText('Viewing in E♭ major; original in F major.')).toBeInTheDocument()
    expect(section('Melody range')).toHaveTextContent('G3 – D5 (a 12th)')
    await expectNoAxeViolations(document.body, { region: true })
  })
})

describe('P3 Ámbito de la melodía (H-037)', () => {
  const lowest = (): HTMLElement => screen.getByRole('textbox', { name: 'Nota más grave' })
  const highest = (): HTMLElement => screen.getByRole('textbox', { name: 'Nota más aguda' })

  it('se ve con su procedencia, se puede verificar y se lee en forma larga', async () => {
    await openSheet(SHEET)
    expect(within(range()).getByText('la3 – mi5 (una 12.ª)')).toHaveAttribute('aria-hidden', 'true')
    expect(within(range()).getByText('de la 3 a mi 5 (una 12.ª)')).toHaveClass('sr-only')
    expect(within(range()).getByText('IA, por verificar')).toBeInTheDocument()
    expect(within(range()).getByText('Editado por mí')).toBeInTheDocument()
    expect(within(range()).getByRole('button', { name: 'Marcar como verificado' })).toBeEnabled()
    expect(within(range()).getByRole('button', { name: 'Usar este valor' })).toBeEnabled()
    expect(within(range()).getByRole('button', { name: 'Quitar mi edición' })).toBeEnabled()
  })

  it('se edita siempre en la original, también con la vista transportada', async () => {
    const { user, editFieldValue } = await openSheet(SHEET)
    await user.selectOptions(selector(), 'Re mayor')
    screen.getByRole('button', { name: 'Editar ámbito de la melodía' }).focus()
    await user.keyboard('{Enter}')
    expect(lowest()).toHaveFocus()
    expect(lowest()).toHaveValue('la3')
    expect(highest()).toHaveValue('mi5')
    expect(lowest()).toHaveAccessibleDescription(
      /aquí se edita siempre en la tonalidad original, fa mayor.*El do central del piano es do4/
    )
    await expectNoAxeViolations(document.body, { region: true })

    await user.clear(lowest())
    await user.type(lowest(), 'Sib3{Enter}')
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'melodyRange',
      value: { lowest: 58, highest: 76 }
    })
    expect(await screen.findByRole('button', { name: 'Editar ámbito de la melodía' })).toHaveFocus()
    expect(liveRegion()).toHaveTextContent('Ámbito de la melodía: guardado.')
  })

  it('los errores van en su campo, que recibe el foco; al revés, lo dice', async () => {
    const { user, editFieldValue } = await openSheet(ORIGINAL_SHEET)
    await user.click(screen.getByRole('button', { name: 'Escribir el ámbito' }))
    await user.type(highest(), 'la')
    expect(highest()).not.toHaveAttribute('aria-invalid')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(lowest()).toHaveFocus()
    expect(lowest()).toHaveAccessibleDescription(/Escribe esta nota con su número de octava/)
    expect(highest()).toHaveAccessibleDescription(/Falta el número de octava/)

    await user.type(lowest(), 'mi5')
    await user.type(highest(), '3')
    await user.keyboard('{Enter}')
    expect(highest()).toHaveFocus()
    expect(highest()).toHaveAttribute('aria-invalid', 'true')
    expect(highest()).toHaveAccessibleDescription(/por debajo de la más grave/)
    expect(lowest()).not.toHaveAttribute('aria-invalid')
    expect(editFieldValue).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })

    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Escribir el ámbito' })).toHaveFocus()
  })

  it('con las notas en letras, también en el editor y en los ejemplos', async () => {
    const { user } = await openSheet(SHEET, { noteNaming: 'letters' })
    expect(within(range()).getByText('A3 – E5 (una 12.ª)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Editar ámbito de la melodía' }))
    expect(lowest()).toHaveValue('A3')
    expect(highest()).toHaveAccessibleDescription('Por ejemplo: E5')
  })

  it('los avisos para la mano derecha siguen a la vista', async () => {
    const { user } = await openSheet(
      sheetWith(SHEET, { fields: { melodyRange: [sheetValue({ lowest: 60, highest: 84 })] } })
    )
    expect(within(range()).queryByText(/Para tu mano derecha/)).not.toBeInTheDocument()
    await user.selectOptions(selector(), 'Sol mayor')
    expect(range()).toHaveTextContent(/sube por encima de do6/)
    expect(range()).not.toHaveTextContent(/baja de do4/)
    await user.selectOptions(selector(), 'Re mayor')
    expect(range()).toHaveTextContent(/baja de do4/)
    expect(within(range()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('más de dos octavas', async () => {
    await openSheet(
      sheetWith(SHEET, { fields: { melodyRange: [sheetValue({ lowest: 60, highest: 85 })] } })
    )
    expect(range()).toHaveTextContent(/abarca más de dos octavas/)
  })

  it('vacío en un cover: dice que la IA lo propone con los acordes, y si está en marcha', async () => {
    const empty = sheetWith(SHEET, { fields: { melodyRange: [], chords: [] } })
    const { emit } = await openSheet(empty)
    expect(range()).toHaveTextContent('Aún no se conoce el ámbito de la melodía.')
    expect(range()).toHaveTextContent('La IA lo propone a la vez que los acordes')
    emit({
      ...empty,
      aiGenerations: [{ kind: 'chords', startedAt: '2026-12-22T10:00:00.000Z' }]
    })
    expect(range()).toHaveTextContent('La IA está buscando el ámbito a la vez que los acordes.')
  })
})
