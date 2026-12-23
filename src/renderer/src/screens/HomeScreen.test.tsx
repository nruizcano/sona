import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibrarySong } from '@shared/domain/library'
import type { SongSheet } from '@shared/domain/songSheet'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok, type SonaMockOverrides } from '../test/sonaMock'
import { COVER_SHEET, done, sheetChannels, sheetValue, sheetWith } from '../test/songSheet'

const NOW = new Date('2026-12-07T12:00:00.000Z')
const AI = { kind: 'ai', model: 'claude' } as const
const VERIFIED = '2026-12-07T10:00:00.000Z'

const songId = (index: number): string => `0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a1${index}`

function librarySong(index: number, title: string): LibrarySong {
  return {
    id: songId(index),
    kind: 'cover',
    title,
    artist: 'Artista',
    key: null,
    arrangementCount: 0,
    lastEditedAt: new Date(NOW.getTime() - (index + 1) * 3_600_000).toISOString(),
    arrangements: []
  }
}

const SONGS = ['Zombie', 'Yesterday', 'Vals', 'Bolero'].map((title, index) =>
  librarySong(index, title)
)

function sheetOf(index: number, fields: Partial<SongSheet['fields']> = {}): SongSheet {
  return sheetWith(COVER_SHEET, {
    song: { ...COVER_SHEET.song, id: songId(index), title: SONGS[index]?.title ?? '' },
    sourceFetch: done(),
    fields
  })
}

function contextText(text: string) {
  return { text, articleTitle: null, description: null, license: null, licenseUrl: null }
}

/** Ficha completa y revisada: sin avisos. */
const COMPLETE = {
  key: [sheetValue({ tonic: 'F', mode: 'major' })],
  tempo: [sheetValue({ bpm: 97 })],
  timeSignature: [sheetValue({ beats: 4, beatType: 4 })],
  chords: [
    sheetValue<SongSheet['fields']['chords'][number]['value']>({
      sections: [
        { type: 'verse', occurrence: 1, key: null, progression: 'C | G', confidence: null }
      ]
    })
  ],
  lyrics: [sheetValue({ plain: null, synced: null, instrumental: true })],
  'context.about': [sheetValue(contextText('De qué trata.'))]
}

type Songs = Window['sona']['songs']

function stubSongs(overrides: SonaMockOverrides['songs'] = {}) {
  const getSheet = vi.fn<Songs['getSheet']>(({ id }) =>
    Promise.resolve(ok(sheetOf(SONGS.findIndex((song) => song.id === id))))
  )
  const searchRecordings = vi.fn<Songs['searchRecordings']>(() =>
    Promise.resolve(ok({ recordings: [] }))
  )
  vi.stubGlobal(
    'sona',
    createSonaMock({
      songs: {
        list: () => Promise.resolve(ok({ songs: SONGS })),
        searchRecordings,
        ...sheetChannels(getSheet),
        ...overrides
      }
    })
  )
  return { getSheet, searchRecordings }
}

async function openHome(locale?: 'en-GB') {
  const result = renderWithRouter('/', locale ? { locale } : {})
  await screen.findByRole('heading', { level: 1 })
  return result
}

const recentList = () => screen.findByRole('list', { name: 'Sigue donde lo dejaste' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
  document.title = ''
})

describe('Inicio (SONA-55)', () => {
  it('CA2: buscar abre Nueva con lo escrito y la búsqueda en marcha, una sola vez', async () => {
    const { searchRecordings } = stubSongs()
    const { router, user } = await openHome()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), ' Zombie ')
    await user.type(screen.getByRole('textbox', { name: 'Artista (opcional)' }), 'YUNGBLUD')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(router.state.location.pathname).toBe('/new')
    expect(await screen.findByRole('heading', { name: 'Resultados' })).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveValue(' Zombie ')
    expect(screen.getByRole('textbox', { name: 'Artista (opcional)' })).toHaveValue('YUNGBLUD')
    expect(searchRecordings).toHaveBeenCalledExactlyOnceWith({
      title: 'Zombie',
      artist: 'YUNGBLUD'
    })

    // Volver a la pestaña no repite la búsqueda.
    await user.click(screen.getByRole('tab', { name: 'Composición' }))
    await user.click(screen.getByRole('tab', { name: 'Cover' }))
    expect(searchRecordings).toHaveBeenCalledOnce()
  })

  it('CA3: sin título, avisa en el campo y no busca', async () => {
    const { searchRecordings } = stubSongs()
    const { router, user } = await openHome()

    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    const title = screen.getByRole('textbox', { name: 'Título' })
    expect(title).toHaveFocus()
    expect(title).toHaveAccessibleDescription('Escribe el título.')
    expect(router.state.location.pathname).toBe('/')
    expect(searchRecordings).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('CA4: "Empieza una composición propia" abre Nueva en Composición', async () => {
    const { searchRecordings } = stubSongs()
    const { router, user } = await openHome()

    await user.click(screen.getByRole('link', { name: 'O empieza una composición propia' }))

    expect(router.state.location.pathname).toBe('/new')
    expect(await screen.findByRole('tab', { name: 'Composición' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(searchRecordings).not.toHaveBeenCalled()
  })

  it('CA5: las tres últimas canciones, en el orden de main, con enlace a su ficha', async () => {
    stubSongs()
    const { router, user } = await openHome()

    const list = await recentList()
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Zombie', 'Yesterday', 'Vals'])
    expect(within(list).getByText('Editada: hace 1 hora')).toBeInTheDocument()
    await within(list).findAllByText(/^Faltan/)
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(within(list).getByRole('link', { name: 'Yesterday' }))
    expect(router.state.location.pathname).toBe(`/library/songs/${songId(1)}`)
  })

  it('CA6 y CA7: dice lo que falta y los datos de IA por verificar', async () => {
    const sheets = [
      sheetOf(0, {
        ...COMPLETE,
        key: [],
        tempo: [],
        timeSignature: [sheetValue({ beats: 4, beatType: 4 }, { provenance: AI })],
        'context.about': [sheetValue(contextText('De qué trata.'), { provenance: AI })]
      }),
      sheetOf(1, { ...COMPLETE, lyrics: [] }),
      sheetOf(2, {
        ...COMPLETE,
        tempo: [sheetValue({ bpm: 97 }, { provenance: AI, verifiedAt: VERIFIED })]
      })
    ]
    stubSongs({
      getSheet: ({ id }) =>
        Promise.resolve(ok(sheets.find((sheet) => sheet.song.id === id) ?? sheetOf(3)))
    })
    await openHome()

    const items = within(await recentList()).getAllByRole('listitem')
    const [zombie, yesterday, vals] = items as [HTMLElement, HTMLElement, HTMLElement]
    expect(await within(zombie).findByText('Faltan la tonalidad y el tempo')).toBeInTheDocument()
    expect(within(zombie).getByText('2 datos de IA por verificar')).toBeInTheDocument()
    expect(await within(yesterday).findByText('Falta la letra')).toBeInTheDocument()
    // Completa y revisada: sin avisos.
    expect(vals).toHaveTextContent(/^ValsEditada: hace 3 horas$/)
  })

  it('si una ficha cambia con Inicio a la vista, sus avisos se actualizan', async () => {
    let notify: (sheet: SongSheet) => void = () => undefined
    stubSongs({
      onSheetChanged: (listener) => {
        notify = listener
        return () => undefined
      }
    })
    await openHome()
    const [zombie] = within(await recentList()).getAllByRole('listitem') as [HTMLElement]
    await within(zombie).findByText(/^Faltan/)

    act(() => notify(sheetOf(0, COMPLETE)))

    expect(within(zombie).queryByText(/^Falta/)).not.toBeInTheDocument()
  })

  it('CA8: sin canciones, solo el buscador', async () => {
    const list = vi.fn(() => Promise.resolve(ok({ songs: [] })))
    stubSongs({ list })
    await openHome()

    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.queryByText('Sigue donde lo dejaste')).not.toBeInTheDocument()
  })

  it('CA8: si la lista falla, avisa, el buscador sigue y se puede reintentar', async () => {
    const list = vi
      .fn<Songs['list']>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockResolvedValue(ok({ songs: SONGS }))
    stubSongs({ list })
    const { user } = await openHome()

    expect(await screen.findByText('No se ha podido cargar tu librería.')).toBeInTheDocument()
    expect(screen.getByRole('search')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await recentList()).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('CA8: si no se puede leer una ficha, su canción sale sin avisos', async () => {
    const getSheet = vi.fn<Songs['getSheet']>(() => Promise.resolve(err('NOT_FOUND')))
    stubSongs({ getSheet })
    await openHome()

    const list = await recentList()
    await waitFor(() => expect(getSheet).toHaveBeenCalledTimes(3))
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).queryByText(/^Falta/)).not.toBeInTheDocument()
  })

  it('CA9: en inglés británico', async () => {
    stubSongs()
    await openHome('en-GB')

    expect(
      screen.getByRole('heading', { level: 1, name: 'What are you going to play today?' })
    ).toBeInTheDocument()
    expect(document.title).toBe('Home · Sona')
    const list = await screen.findByRole('list', { name: 'Pick up where you left off' })
    expect(
      await within(list).findAllByText(
        'Missing: key, tempo, time signature, chords, lyrics and background'
      )
    ).toHaveLength(3)
  })
})
