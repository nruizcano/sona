import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SongSummary } from '@shared/domain/song'
import type { SongSheet } from '@shared/domain/songSheet'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  failure,
  fetching,
  GETSONGBPM,
  LRCLIB,
  noAiCost,
  ORIGINAL_SHEET,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith,
  WIKIPEDIA
} from '../test/songSheet'

type Songs = Window['sona']['songs']
type SheetResult = Awaited<ReturnType<Songs['getSheet']>>

const PATH = `/library/songs/${SHEET_SONG_ID}`

/** `window.sona.songs` falso: lee `sheet`, consulta con `fetchSheetFacts` y emite eventos. */
function stubSheet(sheet: SongSheet | Songs['getSheet'], overrides: Partial<Songs> = {}) {
  const listeners = new Set<(sheet: SongSheet) => void>()
  const getSheet = vi.fn<Songs['getSheet']>(
    typeof sheet === 'function' ? sheet : () => Promise.resolve(ok(sheet))
  )
  const fetchSheetFacts = vi.fn<Songs['fetchSheetFacts']>(() => new Promise(() => undefined))
  const selectFieldValue = vi.fn<Songs['selectFieldValue']>()
  const onSheetChanged = vi.fn<Songs['onSheetChanged']>((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  })
  const songs = { getSheet, fetchSheetFacts, selectFieldValue, onSheetChanged, ...overrides }
  // P1 puede cargarse en algunos tests: vacía.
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

function section(name: string | RegExp): HTMLElement {
  return screen.getByRole('region', { name })
}

function liveRegion(): HTMLElement {
  return within(screen.getByRole('main')).getAllByRole('status').at(-1)!
}

const KEY_F = sheetValue({ tonic: 'F', mode: 'major' })
const TEMPO = sheetValue({ bpm: 97 })
const TIME = sheetValue({ beats: 4, beatType: 4 })
const LYRICS = sheetValue(
  { plain: 'Yesterday\nAll my troubles seemed so far away', synced: null, instrumental: false },
  { provenance: LRCLIB }
)
const ABOUT = sheetValue(
  {
    text: 'Yesterday es una canción de The Beatles.\n\nLa compuso Paul McCartney.',
    articleTitle: 'Yesterday (canción)',
    description: null,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
  },
  {
    provenance: WIKIPEDIA,
    locale: 'es',
    citations: [{ url: 'https://es.wikipedia.org/wiki/Yesterday', title: 'Yesterday (canción)' }]
  }
)

const FULL_SHEET = sheetWith(COVER_SHEET, {
  fields: {
    key: [KEY_F],
    tempo: [TEMPO],
    timeSignature: [TIME],
    lyrics: [LYRICS],
    'context.about': [ABOUT]
  },
  sourceFetch: done()
})

afterEach(() => {
  document.title = ''
})

/** La ficha, sin la lista de canciones que está a su lado (SONA-54). */
function sheetPanel() {
  return within(screen.getByRole('region', { name: /Ficha de la canción|Song sheet/ }))
}

describe('P3 Ficha de canción (SONA-35)', () => {
  it('cover sin consultar: consulta las fuentes al abrir y las secciones se llenan al llegar', async () => {
    const facts = Promise.withResolvers<SheetResult>()
    const fake = stubSheet(COVER_SHEET, { fetchSheetFacts: vi.fn(() => facts.promise) })
    renderWithRouter(PATH)

    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument()
    expect(document.title).toBe('Yesterday · Sona')
    expect(fake.fetchSheetFacts).toHaveBeenCalledExactlyOnceWith({ id: SHEET_SONG_ID })

    // Cabecera: artista, álbum · año · duración y MusicBrainz.
    expect(screen.getByText('The Beatles')).toBeInTheDocument()
    expect(screen.getByText(/^Help! · 1965 ·/)).toBeInTheDocument()
    expect(screen.getByText('2:05')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('link', { name: /Grabación en MusicBrainz/ })).toHaveAttribute(
      'href',
      COVER_SHEET.song.musicBrainzUrl
    )

    // Todas las secciones, en orden, aunque estén vacías (CA1).
    expect(
      sheetPanel()
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
    ).toEqual([
      'Datos musicales',
      'Estructura y acordes',
      'Ámbito de la melodía',
      'Letra',
      'Contexto',
      'Arreglos de esta canción'
    ])

    // Empieza la consulta.
    fake.emit(
      sheetWith(COVER_SHEET, { sourceFetch: fetching(['GetSongBPM', 'LRCLIB', 'Wikipedia']) })
    )
    expect(section('Datos musicales')).toHaveAttribute('aria-busy', 'true')
    expect(within(section('Letra')).getByText('Consultando LRCLIB…')).toBeInTheDocument()
    expect(screen.getByText('Consultando las fuentes de datos…')).toBeInTheDocument()
    expect(document.querySelector('[data-loader="wave"]')).toBeInTheDocument()

    // Llega la letra: su sección se llena y se anuncia; las demás siguen consultando (CA2).
    fake.emit(
      sheetWith(COVER_SHEET, {
        fields: { lyrics: [LYRICS] },
        sourceFetch: fetching(['GetSongBPM', 'Wikipedia'])
      })
    )
    expect(within(section('Letra')).getByText(/All my troubles/)).toBeInTheDocument()
    expect(section('Letra')).not.toHaveAttribute('aria-busy')
    expect(within(section('Contexto')).getByText('Consultando Wikipedia…')).toBeInTheDocument()
    expect(liveRegion()).toHaveTextContent('Ya hay datos en Letra.')

    // Un evento sin datos nuevos no cambia el anuncio.
    fake.emit(
      sheetWith(COVER_SHEET, {
        fields: { lyrics: [LYRICS] },
        sourceFetch: fetching(['GetSongBPM'])
      })
    )
    expect(liveRegion()).toHaveTextContent('Ya hay datos en Letra.')

    // Termina: llega el último evento y después la respuesta.
    fake.emit(FULL_SHEET)
    await act(async () => {
      facts.resolve(ok(FULL_SHEET))
      await facts.promise
    })
    expect(liveRegion()).toHaveTextContent(
      'Ya hay datos en Datos musicales y Contexto. Consulta de las fuentes terminada.'
    )
    expect(screen.getByText(/^Fuentes consultadas el/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver a consultar las fuentes' })).toBeEnabled()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('datos musicales con su procedencia: tonalidad, ♩ = 97 y compás (H-031 CA1)', async () => {
    const fake = stubSheet(FULL_SHEET)
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    // Ya consultada: no se vuelve a pedir sola (H-035 CA3).
    expect(fake.fetchSheetFacts).not.toHaveBeenCalled()
    const data = section('Datos musicales')
    const key = within(data).getByRole('group', { name: 'Tonalidad' })
    expect(within(key).getByText('Fa mayor')).toHaveAttribute('aria-hidden', 'true')
    expect(within(key).getByText('fa mayor')).toHaveClass('sr-only')
    expect(within(key).getByText('GetSongBPM')).toBeInTheDocument()
    expect(within(key).getByRole('link', { name: /Ver en GetSongBPM/ })).toHaveAttribute(
      'href',
      GETSONGBPM.kind === 'source' ? GETSONGBPM.sourceUrl : ''
    )
    const tempo = within(data).getByRole('group', { name: 'Tempo' })
    expect(within(tempo).getByText('♩ = 97')).toBeInTheDocument()
    expect(within(tempo).getByText('negra = 97')).toHaveClass('sr-only')
    expect(within(data).getByRole('group', { name: 'Compás' })).toHaveTextContent('4/4')
    // Sin desacuerdo, no hay "Usar este valor".
    expect(screen.queryByRole('button', { name: 'Usar este valor' })).not.toBeInTheDocument()
  })

  it('"Volver a consultar las fuentes" consulta otra vez y el botón conserva el foco', async () => {
    const fake = stubSheet(FULL_SHEET)
    const { user } = renderWithRouter(PATH)
    const button = await screen.findByRole('button', { name: 'Volver a consultar las fuentes' })

    await user.click(button)
    expect(fake.fetchSheetFacts).toHaveBeenCalledExactlyOnceWith({ id: SHEET_SONG_ID })
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveAttribute('aria-disabled', 'true')
    // Mientras consulta, otro clic no pide nada.
    await user.click(button)
    expect(fake.fetchSheetFacts).toHaveBeenCalledTimes(1)
  })

  it('una fuente con error no bloquea las demás (H-030 CA2)', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        fields: { lyrics: [] },
        sourceFetch: done([failure('LRCLIB', 'SERVICE_UNAVAILABLE')])
      })
    )
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    expect(
      within(section('Letra')).getByText(
        'LRCLIB no responde ahora mismo. Vuelve a intentarlo más tarde.'
      )
    ).toBeInTheDocument()
    expect(
      within(section('Letra')).getByText('Aún no hay letra de esta canción.')
    ).toBeInTheDocument()
    expect(within(section('Datos musicales')).getByText('Fa mayor')).toBeInTheDocument()
    expect(within(section('Contexto')).getByText(/La compuso Paul McCartney/)).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('NO_API_KEY de GetSongBPM: explica que la versión no trae la clave, sin culpar a nadie', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        fields: { key: [], tempo: [], timeSignature: [] },
        sourceFetch: done([failure('GetSongBPM', 'NO_API_KEY')])
      })
    )
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    const data = section('Datos musicales')
    expect(
      within(data).getByText(
        'Esta versión de Sona no incluye la clave de GetSongBPM, el servicio de tempo y tonalidad, así que no se ha consultado. Las demás fuentes funcionan.'
      )
    ).toBeInTheDocument()
    expect(within(data).getAllByText('Sin datos.')).toHaveLength(3)
    // No es un error de la usuaria: ni enlace a Ajustes ni rol de alerta.
    expect(within(data).queryByRole('link', { name: /Ajustes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('NOT_FOUND de cada fuente, con su texto', async () => {
    stubSheet(
      sheetWith(COVER_SHEET, {
        sourceFetch: done([
          failure('GetSongBPM', 'NOT_FOUND'),
          failure('LRCLIB', 'NOT_FOUND'),
          failure('Wikipedia', 'NOT_FOUND')
        ])
      })
    )
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    expect(
      screen.getByText('GetSongBPM no tiene el tempo ni la tonalidad de esta canción.')
    ).toBeInTheDocument()
    expect(screen.getByText('LRCLIB no tiene la letra de esta canción.')).toBeInTheDocument()
    expect(
      screen.getByText('Wikipedia no tiene un artículo sobre esta canción.')
    ).toBeInTheDocument()
  })

  it('sin conexión: se ve lo guardado y cada sección explica el fallo de red (H-030 CA3)', async () => {
    const offline = sheetWith(FULL_SHEET, {
      sourceFetch: done([
        failure('GetSongBPM', 'NETWORK_ERROR'),
        failure('LRCLIB', 'NETWORK_ERROR'),
        failure('Wikipedia', 'NETWORK_ERROR')
      ])
    })
    stubSheet(offline)
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    expect(screen.getByText(/Parece que no hay conexión/)).toBeInTheDocument()
    expect(
      within(section('Letra')).getByText(
        'No se ha podido conectar con LRCLIB. Comprueba la conexión y vuelve a consultar las fuentes.'
      )
    ).toBeInTheDocument()
    // Lo guardado sigue ahí.
    expect(within(section('Letra')).getByText(/All my troubles/)).toBeInTheDocument()
    expect(within(section('Datos musicales')).getByText('Fa mayor')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si el canal de consulta falla, lo dice y deja reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchSheetFacts = vi
      .fn<Songs['fetchSheetFacts']>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockReturnValueOnce(new Promise(() => undefined))
    stubSheet(COVER_SHEET, { fetchSheetFacts })
    const { user } = renderWithRouter(PATH)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se han podido consultar las fuentes de datos.')
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(fetchSheetFacts).toHaveBeenCalledTimes(2)
  })

  describe('desacuerdo entre fuentes (H-031 CA2)', () => {
    const AI_KEY = sheetValue(
      { tonic: 'G', mode: 'major' },
      { provenance: { kind: 'ai', model: 'claude' }, isSelected: false }
    )
    const USER_KEY = sheetValue(
      { tonic: 'Eb', mode: 'major' },
      { provenance: { kind: 'user' }, isSelected: false, verifiedAt: '2026-12-08T10:00:00.000Z' }
    )
    const disagreeing = sheetWith(FULL_SHEET, { fields: { key: [KEY_F, AI_KEY, USER_KEY] } })

    it('muestra todos los valores con su procedencia y deja elegir otro con el teclado', async () => {
      const chosen = sheetWith(disagreeing, {
        fields: {
          key: [{ ...USER_KEY, isSelected: true }, { ...KEY_F, isSelected: false }, AI_KEY]
        }
      })
      const selectFieldValue = vi.fn<Songs['selectFieldValue']>(() => Promise.resolve(ok(chosen)))
      stubSheet(disagreeing, { selectFieldValue })
      const { user } = renderWithRouter(PATH)
      await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

      const key = within(section('Datos musicales')).getByRole('group', { name: 'Tonalidad' })
      const others = within(key).getByRole('list', { name: 'Otros valores' })
      const items = within(others).getAllByRole('listitem')
      expect(items).toHaveLength(2)
      expect(items[0]).toHaveTextContent('Sol mayor')
      expect(items[0]).toHaveTextContent('IA, por verificar')
      expect(items[1]).toHaveTextContent('Mi♭ mayor')
      expect(items[1]).toHaveTextContent('Editado por mí')
      expect(items[1]).toHaveTextContent('Verificado')

      const use = within(items[1]!).getByRole('button', { name: 'Usar este valor' })
      // El botón se describe con su valor (forma larga para el lector).
      expect(use).toHaveAccessibleDescription('mi bemol mayor')
      await expectNoAxeViolations(document.body, { region: true })

      // Con el teclado.
      use.focus()
      await user.keyboard('{Enter}')

      expect(selectFieldValue).toHaveBeenCalledExactlyOnceWith({
        songId: SHEET_SONG_ID,
        valueId: USER_KEY.id
      })
      // El elegido pasa arriba y recibe el foco.
      const selected = await within(key).findByText('Mi♭ mayor', {
        selector: 'span[aria-hidden]'
      })
      await vi.waitFor(() => expect(selected.closest('[tabindex="-1"]')).toHaveFocus())
      expect(
        within(within(key).getByRole('list', { name: 'Otros valores' })).getAllByRole('listitem')[0]
      ).toHaveTextContent('Fa mayor')
    })

    it('si no se puede elegir, lo dice junto al valor', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      stubSheet(disagreeing, {
        selectFieldValue: vi.fn(() => Promise.resolve(err('INTERNAL')))
      })
      const { user } = renderWithRouter(PATH)
      await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

      const items = within(screen.getByRole('list', { name: 'Otros valores' })).getAllByRole(
        'listitem'
      )
      await user.click(within(items[0]!).getByRole('button', { name: 'Usar este valor' }))

      expect(await within(items[0]!).findByRole('alert')).toHaveTextContent(
        'No se ha podido elegir este valor.'
      )
    })
  })

  it('letra completa con sus saltos de línea y su fuente; sin compartir ni exportar (H-034)', async () => {
    stubSheet(FULL_SHEET)
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    const lyrics = section('Letra')
    const text = within(lyrics).getByText(/Yesterday\s+All my troubles/)
    expect(text.textContent).toBe('Yesterday\nAll my troubles seemed so far away')
    expect(text).toHaveClass('whitespace-pre-line')
    expect(within(lyrics).getByText('LRCLIB')).toBeInTheDocument()
    // Solo corregirla (SONA-37): ni copiar, ni compartir, ni exportar (CA2).
    expect(within(lyrics).getAllByRole('button')).toEqual([
      within(lyrics).getByRole('button', { name: 'Editar letra' }),
      within(lyrics).getByRole('button', { name: 'Marcar como verificado' })
    ])
    expect(
      within(lyrics).queryAllByRole('button', {
        name: /copiar|compartir|exportar|descargar|guardar como/i
      })
    ).toEqual([])
    expect(
      within(lyrics).queryAllByRole('link', { name: /compartir|exportar|descargar/i })
    ).toEqual([])
  })

  it('letra instrumental', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        fields: {
          lyrics: [
            sheetValue({ plain: null, synced: null, instrumental: true }, { provenance: LRCLIB })
          ]
        }
      })
    )
    renderWithRouter(PATH)
    expect(
      await screen.findByText('Es una canción instrumental: no tiene letra.')
    ).toBeInTheDocument()
  })

  it('contexto con su fuente enlazada y la licencia junto al texto (H-031 CA3)', async () => {
    stubSheet(FULL_SHEET)
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    const context = section('Contexto')
    expect(
      within(context).getByRole('heading', { level: 3, name: 'De qué trata' })
    ).toBeInTheDocument()
    expect(
      within(context).getByText('Yesterday es una canción de The Beatles.')
    ).toBeInTheDocument()
    expect(within(context).getByText('La compuso Paul McCartney.')).toBeInTheDocument()
    expect(within(context).getByText('Wikipedia')).toBeInTheDocument()
    const sources = within(context).getByRole('list', { name: 'Fuentes' })
    expect(within(sources).getByRole('link', { name: /Yesterday \(canción\)/ })).toHaveAttribute(
      'href',
      'https://es.wikipedia.org/wiki/Yesterday'
    )
    expect(
      within(context).getByRole('link', { name: /Texto de Wikipedia bajo licencia CC BY-SA 4.0/ })
    ).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
  })

  it('un contexto en otro idioma lleva su lang', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        fields: { 'context.about': [{ ...ABOUT, locale: 'en-GB' }] }
      })
    )
    renderWithRouter(PATH)
    const paragraph = await screen.findByText('La compuso Paul McCartney.')
    expect(paragraph.closest('[lang]')).toHaveAttribute('lang', 'en-GB')
  })

  it('secciones sin datos aún; sin arreglos, solo "Nuevo arreglo"', async () => {
    stubSheet(FULL_SHEET)
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    expect(
      within(section('Estructura y acordes')).getByText(
        'Aún no hay secciones ni acordes de esta canción.'
      )
    ).toBeInTheDocument()
    expect(
      within(section('Ámbito de la melodía')).getByText('Aún no se conoce el ámbito de la melodía.')
    ).toBeInTheDocument()
    const arrangements = section('Arreglos de esta canción')
    expect(
      within(arrangements).getByText('Aún no hay arreglos de esta canción.')
    ).toBeInTheDocument()
    expect(
      within(arrangements)
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Nuevo arregloNuevo arreglo de «Yesterday»'])
  })

  it('lista los arreglos de la canción (H-030 CA4)', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        arrangements: [
          {
            id: '2b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69',
            name: 'Sencillo',
            origin: 'created',
            key: { tonic: 'D', mode: 'major' },
            updatedAt: '2026-12-01T10:00:00.000Z'
          }
        ]
      })
    )
    renderWithRouter(PATH)
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    const arrangements = section('Arreglos de esta canción')
    expect(
      within(within(arrangements).getByRole('heading', { level: 3, name: 'Sencillo' })).getByRole(
        'link'
      )
    ).toHaveAttribute('href', '/library/arrangements/2b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69')
    expect(within(arrangements).getByText('Re mayor')).toBeInTheDocument()
  })

  it('composición: datos de la autora, sin estados de fuentes ni consulta', async () => {
    const fake = stubSheet(ORIGINAL_SHEET)
    renderWithRouter(PATH)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nana para Lucía' })
    ).toBeInTheDocument()
    expect(screen.getByText('Composición propia')).toBeInTheDocument()
    expect(fake.fetchSheetFacts).not.toHaveBeenCalled()
    expect(screen.queryByText(/fuentes/i)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Volver a consultar las fuentes' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /MusicBrainz/ })).not.toBeInTheDocument()

    const data = section('Datos musicales')
    expect(within(data).getByText('Mi♭ mayor')).toBeInTheDocument()
    expect(within(data).getByText('mi bemol mayor')).toHaveClass('sr-only')
    // 6/8: el pulso es la negra con puntillo.
    expect(within(data).getByText('♩. = 60')).toHaveAttribute('aria-hidden', 'true')
    expect(within(data).getByText('negra con puntillo = 60')).toHaveClass('sr-only')
    expect(within(data).getByText('6/8')).toBeInTheDocument()
    expect(within(data).getAllByText('Editado por mí')).toHaveLength(3)
    expect(
      within(section('Letra')).getByText('Aún no hay letra de esta canción.')
    ).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('con letras, la tonalidad en letras y la forma larga en solfeo', async () => {
    stubSheet(FULL_SHEET)
    renderWithRouter(PATH, { noteNaming: 'letters' })
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })
    expect(screen.getByText('F mayor')).toBeInTheDocument()
    expect(screen.getByText('fa mayor')).toHaveClass('sr-only')
  })

  it('en inglés británico', async () => {
    stubSheet(
      sheetWith(FULL_SHEET, {
        fields: { lyrics: [] },
        sourceFetch: done([failure('LRCLIB', 'NOT_FOUND'), failure('GetSongBPM', 'NO_API_KEY')])
      })
    )
    renderWithRouter(PATH, { locale: 'en-GB' })
    await screen.findByRole('heading', { level: 1, name: 'Yesterday' })

    expect(
      sheetPanel()
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
    ).toEqual([
      'Musical details',
      'Structure and chords',
      'Melody range',
      'Lyrics',
      'Background',
      'Arrangements of this song'
    ])
    expect(screen.getByText('F major')).toBeInTheDocument()
    expect(screen.getByText('crotchet = 97')).toHaveClass('sr-only')
    expect(screen.getByText('LRCLIB does not have the lyrics of this song.')).toBeInTheDocument()
    expect(screen.getByText(/does not include the key for GetSongBPM/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check the sources again' })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Wikipedia text under the CC BY-SA 4.0 licence/ })
    ).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('se recorre con el teclado en el orden de lectura', async () => {
    stubSheet(FULL_SHEET)
    const { user } = renderWithRouter(PATH)
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Yesterday' })
    h1.focus()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Cerrar ficha' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('link', { name: /Grabación en MusicBrainz/ })).toHaveFocus()
    await user.tab()
    expect(
      screen.getByRole('button', { name: 'Editar título, artista, álbum y año' })
    ).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Borrar canción' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Volver a consultar las fuentes' })).toHaveFocus()
    const key = screen.getByRole('group', { name: 'Tonalidad' })
    await user.tab()
    expect(within(key).getByRole('button', { name: 'Editar tonalidad' })).toHaveFocus()
    await user.tab()
    expect(within(key).getByRole('link', { name: /Ver en GetSongBPM/ })).toHaveFocus()
    await user.tab()
    expect(within(key).getByRole('button', { name: 'Marcar como verificado' })).toHaveFocus()
  })

  describe('estados de la pantalla', () => {
    it('mientras carga, el <h1> ya está y es el mismo al terminar', async () => {
      const { promise, resolve } = Promise.withResolvers<SheetResult>()
      stubSheet(() => promise)
      renderWithRouter(PATH)

      const h1 = await screen.findByRole('heading', { level: 1, name: 'Cargando canción…' })
      expect(document.title).toBe('Cargando canción… · Sona')
      expect(screen.getByText('Cargando la ficha…')).toBeInTheDocument()

      resolve(ok(FULL_SHEET))
      expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBe(h1)
    })

    it('si no existe, lo dice y enlaza a Mi librería', async () => {
      stubSheet(() => Promise.resolve(err('NOT_FOUND')))
      const { router, user } = renderWithRouter(PATH)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
      ).toBeInTheDocument()
      expect(document.title).toBe('No se ha encontrado esta canción · Sona')
      await expectNoAxeViolations(document.body, { region: true })

      await user.click(screen.getByRole('link', { name: 'Ir a Mi librería' }))
      expect(router.state.location.pathname).toBe('/library')
    })

    it('con un id que no es un UUID, no pregunta a main y dice que no existe', async () => {
      const fake = stubSheet(FULL_SHEET)
      renderWithRouter('/library/songs/no-es-un-id')

      expect(
        await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
      ).toBeInTheDocument()
      expect(fake.getSheet).not.toHaveBeenCalled()
      expect(fake.onSheetChanged).not.toHaveBeenCalled()
    })

    it('con un error al leer, muestra el mensaje y deja reintentar', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const getSheet = vi
        .fn<Songs['getSheet']>()
        .mockResolvedValueOnce(err('INTERNAL'))
        .mockResolvedValueOnce(ok(FULL_SHEET))
      stubSheet(getSheet)
      const { user } = renderWithRouter(PATH)

      const h1 = await screen.findByRole('heading', {
        level: 1,
        name: 'No se ha podido abrir la canción'
      })
      expect(screen.getByRole('alert')).toHaveTextContent('Algo ha fallado. Vuelve a intentarlo.')
      await expectNoAxeViolations(document.body, { region: true })

      await user.click(screen.getByRole('button', { name: 'Reintentar' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBe(h1)
      expect(h1).toHaveFocus()
    })

    it('si la promesa se rechaza, muestra el error genérico', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      stubSheet(() => Promise.reject(new Error('puente')))
      renderWithRouter(PATH)

      expect(
        await screen.findByRole('heading', { level: 1, name: 'No se ha podido abrir la canción' })
      ).toBeInTheDocument()
    })

    const CREATED: SongSummary = {
      id: SHEET_SONG_ID,
      kind: 'cover',
      title: 'Yesterday',
      artist: 'The Beatles',
      key: null,
      timeSignature: null,
      tempo: null,
      createdAt: '2026-12-07T10:00:00.000Z',
      updatedAt: '2026-12-07T10:00:00.000Z'
    }

    it('con la canción recién creada en el estado de navegación se pinta en seguida', async () => {
      const { promise, resolve } = Promise.withResolvers<SheetResult>()
      stubSheet(() => promise)
      const { router } = renderWithRouter('/library')
      await screen.findByRole('heading', { level: 1, name: 'Mi librería' })

      // Con `act`: el foco se mueve en un efecto, justo después de pintar.
      await act(() => router.navigate(PATH, { state: { song: CREATED } }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toHaveFocus()
      expect(screen.getByText('The Beatles')).toBeInTheDocument()
      expect(screen.getByText('Cargando la ficha…')).toBeInTheDocument()

      // Lo guardado manda: si se borró, se dice.
      resolve(err('NOT_FOUND'))
      expect(
        await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
      ).toBeInTheDocument()
    })

    it('ignora un estado de navegación que no es de esta canción', async () => {
      stubSheet(() => new Promise(() => undefined))
      const { router } = renderWithRouter('/library')
      await screen.findByRole('heading', { level: 1, name: 'Mi librería' })

      await router.navigate(PATH, {
        state: { song: { ...CREATED, id: '1b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69' } }
      })
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Cargando canción…' })
      ).toBeInTheDocument()
    })
  })
})
