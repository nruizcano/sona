import { act, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AiSpend } from '@shared/ai/spend'
import type { ChordsValue } from '@shared/domain/songFacts'
import type { AiGenerationKind, SongSheet } from '@shared/domain/songSheet'
import { aiChannels, SPEND } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  fetching,
  noAiCost,
  ORIGINAL_SHEET,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith,
  WIKIPEDIA
} from '../test/songSheet'

/** Pedir acordes, contexto o la ficha entera a la IA (P3; SONA-38: H-033, H-035, H-022 CA2). */

type Songs = Window['sona']['songs']
type Ai = Window['sona']['ai']
type SheetResult = Awaited<ReturnType<Songs['generateChords']>>

const PATH = `/library/songs/${SHEET_SONG_ID}`
const AI = { kind: 'ai', model: 'claude' } as const
const PAID = /Esta consulta sí ha gastado un poco de saldo/

const SHEET = sheetWith(COVER_SHEET, { sourceFetch: done() })
/** Cover introducido a mano. */
const MANUAL = sheetWith(SHEET, {
  song: { ...SHEET.song, mbid: null, musicBrainzUrl: null }
})

function text(value: string) {
  return { text: value, articleTitle: null, description: null, license: null, licenseUrl: null }
}

const CHORDS_VALUE: ChordsValue = {
  sections: [
    { type: 'verse', occurrence: 1, key: null, progression: '| C . G . | Am |', confidence: 'high' }
  ]
}
const CHORDS = sheetValue(CHORDS_VALUE, { provenance: AI })
const WITH_CHORDS = sheetWith(SHEET, { fields: { chords: [CHORDS] } })
const CONTEXT_FIELDS: Partial<SongSheet['fields']> = {
  'context.about': [
    sheetValue(text('Habla de una ruptura.'), {
      provenance: AI,
      locale: 'es',
      citations: [
        { url: 'https://www.songfacts.com/yesterday', title: 'Yesterday by The Beatles' },
        { url: 'https://example.org/a', title: 'https://example.org/a' }
      ]
    }),
    sheetValue(
      { ...text('Es una canción de 1965.'), articleTitle: 'Yesterday (canción)' },
      { provenance: WIKIPEDIA, locale: 'es', isSelected: false }
    )
  ],
  'context.composition': [
    sheetValue(text('He dreamt the melody.'), { provenance: AI, locale: 'en-GB' })
  ],
  'context.trivia': [
    sheetValue(text('Se llamó «Scrambled Eggs».\nTiene miles de versiones.'), {
      provenance: AI,
      locale: 'es'
    })
  ]
}
const WITH_CONTEXT = sheetWith(SHEET, { fields: CONTEXT_FIELDS })

function running(sheet: SongSheet, ...kinds: AiGenerationKind[]): SongSheet {
  return {
    ...sheet,
    aiGenerations: kinds.map((kind) => ({ kind, startedAt: '2026-12-22T10:00:00.000Z' }))
  }
}

function estimate(expensive: boolean): Ai['estimate'] {
  return () =>
    Promise.resolve(
      ok({
        typicalUsd: 0.12,
        worstCaseUsd: 0.35,
        typicalEur: 0.11,
        worstCaseEur: 0.32,
        expensive,
        calibrated: false,
        warnExpensive: true
      })
    )
}

interface Overrides {
  songs?: Partial<Songs>
  ai?: Partial<Ai>
  locale?: 'en-GB'
}

async function openSheet(sheet: SongSheet, { songs, ai, locale }: Overrides = {}) {
  const sheetListeners = new Set<(sheet: SongSheet) => void>()
  const spendListeners = new Set<(spend: AiSpend) => void>()
  const never = () => new Promise<never>(() => undefined)
  const channels = {
    getSheet: vi.fn<Songs['getSheet']>(() => Promise.resolve(ok(sheet))),
    generateChords: vi.fn<Songs['generateChords']>(never),
    generateContext: vi.fn<Songs['generateContext']>(never),
    fillWithAi: vi.fn<Songs['fillWithAi']>(never),
    findFactsWithAi: vi.fn<Songs['findFactsWithAi']>(never),
    getAiCost: noAiCost,
    ...songs
  }
  vi.stubGlobal(
    'sona',
    createSonaMock({
      songs: {
        ...channels,
        list: () => Promise.resolve(ok({ songs: [] })),
        onSheetChanged: (listener) => {
          sheetListeners.add(listener)
          return () => sheetListeners.delete(listener)
        }
      },
      ai: {
        ...aiChannels(),
        estimate: estimate(false),
        onSpendChanged: (listener) => {
          spendListeners.add(listener)
          return () => spendListeners.delete(listener)
        },
        ...ai
      }
    })
  )
  const rendered = renderWithRouter(PATH, locale ? { locale } : {})
  await screen.findByRole('heading', { level: 1, name: sheet.song.title })
  // Deja que lleguen la clave y el gasto.
  await act(async () => Promise.resolve())
  return {
    ...rendered,
    fake: channels,
    emit: (next: SongSheet) => act(() => sheetListeners.forEach((listener) => listener(next))),
    emitSpend: (next: AiSpend) =>
      act(async () => {
        spendListeners.forEach((listener) => listener(next))
        await Promise.resolve()
      })
  }
}

function section(name: string): HTMLElement {
  return screen.getByRole('region', { name })
}
function button(name: string): HTMLElement {
  return screen.getByRole('button', { name })
}
function liveRegion(): HTMLElement {
  return within(screen.getByRole('main')).getAllByRole('status').at(-1)!
}

describe('P3 Pedir acordes a la IA (H-033)', () => {
  it('sin acordes: los pide, dice que está en marcha, los muestra y conserva el foco', async () => {
    const answer = Promise.withResolvers<SheetResult>()
    const generateChords = vi.fn<Songs['generateChords']>(() => answer.promise)
    const { user, emit } = await openSheet(SHEET, { songs: { generateChords } })
    const chords = section('Estructura y acordes')
    const ask = within(chords).getByRole('button', { name: 'Sugerir acordes con IA' })
    expect(ask).toHaveAccessibleDescription(/Puede equivocarse.*gasta un poco de saldo/)
    expect(within(chords).getByRole('button', { name: 'Escribir los acordes' })).toBeVisible()

    // Doble clic: una sola petición, sin diálogo (no es cara).
    await user.dblClick(ask)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(generateChords).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      confirmedExpensive: false
    })

    emit(running(SHEET, 'chords'))
    // Sin `aria-busy`: tarda minutos y la sección se debe poder leer.
    expect(chords).not.toHaveAttribute('aria-busy')
    expect(ask).toHaveTextContent('Buscando los acordes…')
    // El borde de luz sigue mientras trabaja (SONA-51).
    expect(ask.querySelector('[data-light-border]')).toBeInTheDocument()
    // En una sección, la rueda; la ola queda para la ficha entera (SONA-51).
    expect(chords.querySelector('[data-loader="wheel"]')).toBeInTheDocument()
    expect(ask).toHaveAttribute('aria-disabled', 'true')
    expect(ask).toHaveFocus()
    expect(ask).toHaveAccessibleDescription(/un par de minutos.*puedes seguir usando Sona/)
    expect(liveRegion()).toHaveTextContent(
      'La IA está buscando los acordes y el ámbito de la melodía.'
    )
    // El resto de la ficha sigue utilizable, también el contexto.
    expect(button('Añadir tonalidad')).toBeEnabled()
    expect(button('Generar el contexto con IA')).not.toHaveAttribute('aria-disabled')
    await expectNoAxeViolations(document.body, { region: true })

    emit(WITH_CHORDS)
    await act(async () => {
      answer.resolve(ok(WITH_CHORDS))
      await answer.promise
    })
    expect(chords).not.toHaveAttribute('aria-busy')
    expect(within(chords).getByText('IA, por verificar')).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent(
      'La IA ha terminado de buscar los acordes y el ámbito de la melodía.'
    )
    expect(ask).toHaveFocus()
    expect(ask).toHaveTextContent('Volver a sugerir los acordes con IA')
    // Regenerar: se dice qué no cambia.
    expect(ask).toHaveAccessibleDescription(
      /No cambia nada de lo que tú hayas editado, elegido o verificado/
    )
  })

  it('avisa del coste, enlaza las fuentes y dice que falta el ámbito (SONA-56)', async () => {
    const found = sheetWith(SHEET, {
      fields: {
        chords: WITH_CHORDS.fields.chords.map((value) => ({
          ...value,
          citations: [{ url: 'https://example.com/live-forever', title: 'Live Forever chords' }]
        }))
      }
    })
    const generateChords = vi.fn<Songs['generateChords']>(() => Promise.resolve(ok(found)))
    const { user } = await openSheet(SHEET, {
      songs: { generateChords },
      ai: { estimate: estimate(true) }
    })
    const chords = section('Estructura y acordes')
    const ask = within(chords).getByRole('button', { name: 'Sugerir acordes con IA' })
    expect(ask).toHaveAccessibleDescription(/busca en internet/)
    await user.click(ask)
    const dialog = await screen.findByRole('alertdialog')
    expect(generateChords).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Sugerir' }))
    expect(generateChords).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      confirmedExpensive: true
    })

    const list = await within(chords).findByRole('list', { name: 'Fuentes' })
    expect(within(list).getByRole('link', { name: /Live Forever chords/ })).toHaveAttribute(
      'href',
      'https://example.com/live-forever'
    )
    const notFound = 'La IA no ha encontrado el ámbito de la melodía.'
    expect(within(chords).getByText(notFound, { exact: false })).toBeVisible()
    expect(within(chords).queryByText(/no ha encontrado los acordes/)).not.toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent(notFound)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('un fallo cobrado lo dice con su motivo, sin alerta, y lo guardado sigue', async () => {
    const generateChords = vi.fn<Songs['generateChords']>(() =>
      Promise.resolve(err('AI_SONG_UNKNOWN'))
    )
    const { user } = await openSheet(WITH_CHORDS, { songs: { generateChords } })
    await user.click(button('Volver a sugerir los acordes con IA'))

    const chords = section('Estructura y acordes')
    expect(
      await within(chords).findByText(/^No se han podido sugerir los acordes ni el ámbito/)
    ).toBeVisible()
    expect(within(chords).getByText(PAID)).toBeInTheDocument()
    expect(within(chords).getByText('Estrofa')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent(PAID)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('sin saldo: aviso de pausa con enlace a la consola, y se puede reintentar', async () => {
    const generateChords = vi.fn<Songs['generateChords']>(() =>
      Promise.resolve(err('CREDIT_EXHAUSTED'))
    )
    const { user } = await openSheet(SHEET, { songs: { generateChords } })
    await user.click(button('Sugerir acordes con IA'))
    const chords = section('Estructura y acordes')
    expect(await within(chords).findByText('IA en pausa.')).toBeInTheDocument()
    expect(
      within(chords).getByRole('link', { name: /Recargar en la consola de Anthropic/ })
    ).toBeInTheDocument()
    await user.click(button('Sugerir acordes con IA'))
    expect(generateChords).toHaveBeenCalledTimes(2)
  })

  it('si no se puede estimar el coste, no llama a la IA y lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user, fake } = await openSheet(SHEET, {
      ai: { estimate: () => Promise.resolve(err('INTERNAL')) }
    })
    await user.click(button('Sugerir acordes con IA'))
    expect(
      await within(section('Estructura y acordes')).findByText(
        'Algo ha fallado. Vuelve a intentarlo.'
      )
    ).toBeInTheDocument()
    expect(fake.generateChords).not.toHaveBeenCalled()
  })

  it('una clave no válida enlaza a Ajustes › IA', async () => {
    const { user } = await openSheet(SHEET, {
      songs: { generateChords: () => Promise.resolve(err('INVALID_API_KEY')) }
    })
    await user.click(button('Sugerir acordes con IA'))
    expect(
      await within(section('Estructura y acordes')).findByRole('link', { name: 'Ir a Ajustes' })
    ).toHaveAttribute('href', '/settings/ai')
  })

  it('sale de la ficha y vuelve con la generación en marcha: la ve y se anuncia el final', async () => {
    const answer = Promise.withResolvers<SheetResult>()
    let stored = SHEET
    const { user, router, emit } = await openSheet(SHEET, {
      songs: {
        generateChords: () => answer.promise,
        getSheet: () => Promise.resolve(ok(stored))
      }
    })
    await user.click(button('Sugerir acordes con IA'))
    stored = running(SHEET, 'chords')
    emit(stored)
    await act(() => router.navigate('/library'))
    await act(() => router.navigate(PATH))

    expect(await screen.findByRole('button', { name: 'Buscando los acordes…' })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    await act(async () => {
      answer.resolve(ok(WITH_CHORDS))
      await answer.promise
    })
    expect(liveRegion()).toHaveTextContent(
      'La IA ha terminado de buscar los acordes y el ámbito de la melodía.'
    )
  })

  it('si falla cuando ya no está en la ficha, no salta nada; al volver lo ve en su sección', async () => {
    const answer = Promise.withResolvers<SheetResult>()
    const { user, router } = await openSheet(SHEET, {
      songs: { generateChords: () => answer.promise }
    })
    await user.click(button('Sugerir acordes con IA'))
    await act(() => router.navigate('/library'))
    await act(async () => {
      answer.resolve(err('AI_RESPONSE_UNUSABLE', { reason: 'max_tokens' }))
      await answer.promise
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(PAID)).not.toBeInTheDocument()

    await act(() => router.navigate(PATH))
    expect(await within(section('Estructura y acordes')).findByText(PAID)).toBeInTheDocument()
    expect(liveRegion()).toBeEmptyDOMElement()
  })
})

describe('P3 Contexto con IA (H-035)', () => {
  it('avisa del coste antes; cancelar no genera nada y devuelve el foco', async () => {
    const { user, fake } = await openSheet(SHEET, { ai: { estimate: estimate(true) } })
    const ask = button('Generar el contexto con IA')
    expect(ask).toHaveAccessibleDescription(/los tres textos a la vez/)
    // Nada se genera solo.
    expect(fake.generateContext).not.toHaveBeenCalled()

    await user.click(ask)
    const dialog = await screen.findByRole('alertdialog', { name: '¿Generar el contexto con IA?' })
    expect(dialog).toHaveTextContent(/0,11\s€ \(como mucho 0,32\s€\)/)
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await vi.waitFor(() => expect(ask).toHaveFocus())
    expect(fake.generateContext).not.toHaveBeenCalled()

    await user.click(ask)
    await user.click(await screen.findByRole('button', { name: 'Generar' }))
    expect(fake.generateContext).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      confirmedExpensive: true
    })
  })

  it('si main pide confirmar, abre el aviso con sus importes y repite la petición', async () => {
    const generateContext = vi
      .fn<Songs['generateContext']>()
      .mockResolvedValueOnce(
        err('CONFIRMATION_REQUIRED', {
          typicalUsd: 0.2,
          worstCaseUsd: 0.5,
          typicalEur: 0.19,
          worstCaseEur: 0.47
        })
      )
      .mockResolvedValueOnce(ok(WITH_CONTEXT))
    const { user } = await openSheet(SHEET, { songs: { generateContext } })
    await user.click(button('Generar el contexto con IA'))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(/0,19\s€/)
    await user.click(within(dialog).getByRole('button', { name: 'Generar' }))
    expect(generateContext).toHaveBeenLastCalledWith({
      songId: SHEET_SONG_ID,
      confirmedExpensive: true
    })
    expect(await screen.findByText('Habla de una ruptura.')).toBeInTheDocument()
  })

  it('muestra los tres textos con sus fuentes, junto al de Wikipedia, y el idioma si es otro', async () => {
    await openSheet(WITH_CONTEXT)
    const about = screen.getByRole('group', { name: 'De qué trata' })
    const [sources] = within(about).getAllByRole('list', { name: 'Fuentes' })
    const links = within(sources!).getAllByRole('link')
    expect(links[0]).toHaveAccessibleName(/^Yesterday by The Beatles \(songfacts\.com\)/)
    expect(links[1]).toHaveAccessibleName(/^example\.org\/a/)
    // Wikipedia convive como otro valor, y no se dice que se contradigan.
    const others = within(about).getByRole('list', { name: 'Otros valores' })
    expect(within(others).getByText('Es una canción de 1965.')).toBeInTheDocument()
    expect(within(others).getByRole('link', { name: /Yesterday \(canción\)/ })).toBeInTheDocument()
    expect(within(about).queryByText(/no coinciden/)).not.toBeInTheDocument()
    // El botón se describe con la procedencia, no con el texto entero.
    expect(
      within(others).getByRole('button', { name: 'Usar este valor' })
    ).toHaveAccessibleDescription(/^Fuente:\s*Wikipedia$/)

    const composition = screen.getByRole('group', { name: 'Cómo se compuso' })
    expect(
      within(composition).getByText('He dreamt the melody.').closest('[lang]')
    ).toHaveAttribute('lang', 'en-GB')
    expect(within(composition).getByText(/^Generado en inglés\./)).toBeInTheDocument()
    expect(within(about).queryByText(/^Generado en/)).not.toBeInTheDocument()

    const trivia = screen.getByRole('group', { name: 'Curiosidades' })
    expect(
      within(trivia)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Se llamó «Scrambled Eggs».', 'Tiene miles de versiones.'])
    // Un solo botón para los tres.
    expect(within(section('Contexto')).getAllByRole('button', { name: /con IA$/ })).toHaveLength(1)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('«Curiosidades» se puede escribir a mano, una por línea', async () => {
    const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(WITH_CONTEXT)))
    const { user } = await openSheet(SHEET, { songs: { editFieldValue } })
    await user.click(button('Añadir «Curiosidades»'))
    const input = screen.getByRole('textbox', { name: 'Curiosidades' })
    expect(input).toHaveAccessibleDescription('Escribe cada curiosidad en una línea.')
    await user.type(input, 'Una{Enter}Otra')
    await user.click(button('Guardar'))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'context.trivia',
      value: { text: 'Una\nOtra' }
    })
  })
})

describe('P3 Rellenar la ficha con IA (H-022 CA2)', () => {
  it('solo en covers introducidos a mano', async () => {
    const { unmount } = await openSheet(SHEET)
    expect(screen.queryByRole('button', { name: 'Rellenar la ficha con IA' })).toBeNull()
    unmount()
    await openSheet(MANUAL)
    expect(button('Rellenar la ficha con IA')).toBeVisible()
  })

  it('en marcha: se ve en cada sección afectada y acordes y contexto quedan desactivados', async () => {
    const { user, fake } = await openSheet(running(MANUAL, 'fill'))
    expect(button('Rellenando la ficha…')).toHaveAttribute('aria-disabled', 'true')
    expect(document.querySelectorAll('[data-loader="wave"]')).toHaveLength(1)
    expect(document.querySelector('[data-loader="wheel"]')).not.toBeInTheDocument()
    for (const name of ['Datos musicales', 'Estructura y acordes', 'Contexto']) {
      expect(section(name)).not.toHaveAttribute('aria-busy')
      expect(
        within(section(name)).getByText(/Estos datos llegarán cuando termine/)
      ).toBeInTheDocument()
    }
    expect(section('Letra')).not.toHaveAttribute('aria-busy')
    const chords = button('Sugerir acordes con IA')
    expect(chords).toHaveAttribute('aria-disabled', 'true')
    expect(chords).toHaveAccessibleDescription(/La IA está rellenando la ficha/)
    // Un botón que no se puede usar no lleva luz.
    expect(chords.querySelector('[data-light-border]')).not.toBeInTheDocument()
    await user.click(chords)
    await user.click(button('Generar el contexto con IA'))
    expect(fake.generateChords).not.toHaveBeenCalled()
    expect(fake.generateContext).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it.each(['chords', 'context'] as const)(
    'con %s en marcha, espera y dice por qué',
    async (kind) => {
      const { user, fake } = await openSheet(running(MANUAL, kind))
      const fill = button('Rellenar la ficha con IA')
      expect(fill).toHaveAttribute('aria-disabled', 'true')
      expect(fill).toHaveAccessibleDescription(
        'Podrás rellenar la ficha cuando la IA termine con los acordes o el contexto.'
      )
      await user.click(fill)
      expect(fake.fillWithAi).not.toHaveBeenCalled()
    }
  )
})

describe('P3 Datos musicales que no tienen las fuentes (SONA-52)', () => {
  const NAME = 'Buscar con IA lo que falta'
  const KEY = sheetValue({ tonic: 'E', mode: 'minor' } as const, { provenance: AI })
  const TEMPO = sheetValue({ bpm: 83 }, { provenance: AI })
  const TIME = sheetValue({ beats: 4, beatType: 4 } as const, { provenance: AI })
  const EMPTY = sheetWith(SHEET, { fields: { key: [], tempo: [], timeSignature: [] } })
  const ALL = sheetWith(EMPTY, {
    fields: { key: [KEY], tempo: [TEMPO], timeSignature: [TIME] }
  })

  it('avisa del coste, los pide y, al llegar todos, el foco pasa al encabezado', async () => {
    const answer = Promise.withResolvers<SheetResult>()
    const findFactsWithAi = vi.fn<Songs['findFactsWithAi']>(() => answer.promise)
    const { user, emit } = await openSheet(EMPTY, {
      songs: { findFactsWithAi },
      ai: { estimate: estimate(true) }
    })
    const musical = section('Datos musicales')
    const ask = within(musical).getByRole('button', { name: NAME })
    expect(ask).toHaveAccessibleDescription(/la tonalidad, el tempo y el compás/)
    await user.click(ask)
    const dialog = await screen.findByRole('alertdialog', {
      name: '¿Buscar con IA los datos que faltan?'
    })
    await user.click(within(dialog).getByRole('button', { name: 'Buscar' }))
    expect(findFactsWithAi).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      confirmedExpensive: true
    })
    await vi.waitFor(() => expect(ask).toHaveFocus())

    emit(running(EMPTY, 'facts'))
    expect(ask).toHaveTextContent('Buscando lo que falta…')
    expect(liveRegion()).toHaveTextContent('La IA está buscando los datos que faltan.')
    // Los acordes se pueden pedir a la vez.
    expect(button('Sugerir acordes con IA')).not.toHaveAttribute('aria-disabled')
    await expectNoAxeViolations(document.body, { region: true })

    emit(ALL)
    await act(async () => {
      answer.resolve(ok(ALL))
      await answer.promise
    })
    expect(screen.queryByRole('button', { name: NAME })).toBeNull()
    expect(within(musical).getAllByText('IA, por verificar')).toHaveLength(3)
    expect(within(musical).getByRole('heading', { name: 'Datos musicales' })).toHaveFocus()
    expect(liveRegion()).toHaveTextContent(/^La IA ha terminado de buscar los datos musicales\.$/)
  })

  it('dice qué no ha encontrado, en la sección y al lector de pantalla', async () => {
    const found = sheetWith(EMPTY, { fields: { key: [KEY] } })
    const { user } = await openSheet(EMPTY, {
      songs: { findFactsWithAi: () => Promise.resolve(ok(found)) }
    })
    await user.click(button(NAME))
    const message = /La IA no ha encontrado estos datos: el tempo y el compás\./
    expect(await within(section('Datos musicales')).findByText(message)).toBeVisible()
    expect(liveRegion()).toHaveTextContent(message)
    expect(button(NAME)).toHaveFocus()
    expect(button(NAME)).toHaveAccessibleDescription(/que faltan: el tempo y el compás\./)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si no encuentra ninguno, lo dice con lo que ha pasado con el saldo', async () => {
    const { user } = await openSheet(EMPTY, {
      songs: { findFactsWithAi: () => Promise.resolve(err('AI_SONG_UNKNOWN')) }
    })
    await user.click(button(NAME))
    const musical = section('Datos musicales')
    expect(
      await within(musical).findByText('No se han podido encontrar los datos que faltan.')
    ).toBeVisible()
    expect(within(musical).getByText(PAID)).toBeInTheDocument()
  })

  it.each([
    ['no falta ninguno', ALL],
    ['se introdujo a mano', sheetWith(MANUAL, { fields: EMPTY.fields })],
    [
      'las fuentes aún no han contestado',
      sheetWith(EMPTY, { sourceFetch: fetching(['GetSongBPM']) })
    ],
    ['es una composición propia', ORIGINAL_SHEET]
  ])('no se ofrece si %s', async (_case, sheet) => {
    await openSheet(sheet)
    expect(screen.queryByRole('button', { name: NAME })).toBeNull()
  })

  it('enlaza las fuentes de cada dato que las tenga', async () => {
    const citations = [{ url: 'https://example.com/zombie', title: 'Zombie: key and BPM' }]
    await openSheet(sheetWith(ALL, { fields: { key: [{ ...KEY, citations }], tempo: [TEMPO] } }))
    const key = screen.getByRole('group', { name: 'Tonalidad' })
    const sources = within(key).getByRole('list', { name: 'Fuentes' })
    expect(within(sources).getByRole('link')).toHaveAccessibleName(
      /^Zombie: key and BPM \(example\.com\)/
    )
    const tempo = screen.getByRole('group', { name: 'Tempo' })
    expect(within(tempo).queryByRole('list', { name: 'Fuentes' })).toBeNull()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('está en inglés', async () => {
    await openSheet(EMPTY, { locale: 'en-GB' })
    expect(button('Find what is missing with AI')).toHaveAccessibleDescription(
      /the key, the tempo and the time signature/
    )
  })
})

describe('P3 IA no disponible', () => {
  it('sin clave: desactivada, con el motivo y el enlace a Ajustes; a mano sí se puede', async () => {
    const { user, fake } = await openSheet(MANUAL, {
      ai: { getKeyStatus: () => Promise.resolve(ok({ configured: false, source: null })) }
    })
    for (const name of [
      'Rellenar la ficha con IA',
      'Sugerir acordes con IA',
      'Generar el contexto con IA'
    ]) {
      expect(button(name)).toHaveAttribute('aria-disabled', 'true')
      expect(button(name)).toHaveAccessibleDescription(/añade tu clave de la API de Claude/)
      await user.click(button(name))
    }
    expect(fake.generateChords).not.toHaveBeenCalled()
    expect(
      within(section('Estructura y acordes')).getByRole('link', { name: 'Ir a Ajustes › IA' })
    ).toBeInTheDocument()
    expect(button('Escribir los acordes')).toBeEnabled()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('en pausa por el límite: un solo aviso, y se activa sola al cambiar el gasto', async () => {
    const limit: AiSpend = { ...SPEND, limitEur: 5, limitUsd: 5.4, limitReached: true }
    const { emitSpend } = await openSheet(SHEET, {
      ai: { getSpend: () => Promise.resolve(ok(limit)) }
    })
    expect(screen.getAllByText('IA en pausa.')).toHaveLength(1)
    const chords = button('Sugerir acordes con IA')
    expect(chords).toHaveAttribute('aria-disabled', 'true')
    expect(chords).toHaveAccessibleDescription(/límite mensual/)
    await expectNoAxeViolations(document.body, { region: true })

    await emitSpend(SPEND)
    expect(chords).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByText('IA en pausa.')).not.toBeInTheDocument()
  })

  it('composición propia: ninguna acción de IA ni consulta; acordes y contexto, a mano', async () => {
    const getKeyStatus = vi.fn<Ai['getKeyStatus']>()
    await openSheet(ORIGINAL_SHEET, { ai: { getKeyStatus } })
    expect(screen.queryByRole('button', { name: /IA/ })).not.toBeInTheDocument()
    expect(getKeyStatus).not.toHaveBeenCalled()
    expect(button('Escribir los acordes')).toBeEnabled()
    expect(button('Añadir «Cómo se compuso»')).toBeEnabled()
    await expectNoAxeViolations(document.body, { region: true })
  })
})

describe('P3 Coste de IA de la ficha (ADR 0006 D5)', () => {
  it('oculto sin gasto; aparece (también si la respuesta no sirvió) y se actualiza con el gasto', async () => {
    const cost = { totalUsd: 0, totalEur: 0, calls: 0 }
    const { emitSpend } = await openSheet(SHEET, {
      songs: { getAiCost: () => Promise.resolve(ok({ ...cost })) }
    })
    expect(screen.queryByText(/Coste de IA/)).not.toBeInTheDocument()

    Object.assign(cost, { totalUsd: 0.004, totalEur: 0.0037, calls: 0 })
    await emitSpend(SPEND)
    expect(
      screen.getByText(/Coste de IA de esta ficha: menos de 0,01\s€ \(aprox\.\)/)
    ).toBeVisible()

    Object.assign(cost, { totalUsd: 0.15, totalEur: 0.14, calls: 2 })
    await emitSpend(SPEND)
    expect(screen.getByText(/Coste de IA de esta ficha: ≈ 0,14\s€ \(aprox\.\)/)).toBeVisible()
  })
})

it('en inglés británico', async () => {
  await openSheet(sheetWith(MANUAL, { fields: { ...CONTEXT_FIELDS, chords: [CHORDS] } }), {
    locale: 'en-GB'
  })
  expect(button('Fill in the details with AI')).toBeInTheDocument()
  expect(button('Suggest the chords again with AI')).toBeInTheDocument()
  expect(screen.getByRole('group', { name: 'How it was written' })).toBeInTheDocument()
  expect(screen.getAllByText(/^Generated in Spanish\./).length).toBeGreaterThan(0)
  await expectNoAxeViolations(document.body, { region: true })
})
