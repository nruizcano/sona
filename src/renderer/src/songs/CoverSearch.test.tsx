import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type {
  CreateCoverFromRecordingInput,
  RecordingSearchResult,
  SongSummary
} from '@shared/domain/song'
import type { SonaApi } from '@shared/ipc/api'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { sheetChannels, sheetFromSummary } from '../test/songSheet'

const SONG_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
const EXISTING_ID = '7d1e2f3a-4b5c-4d6e-8f70-819203a4b5c6'
const NOW = '2026-12-08T10:00:00.000Z'

const STUDIO: RecordingSearchResult = {
  mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69',
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: 'A Night at the Opera',
  year: 1975,
  durationMs: 354_000,
  disambiguation: null,
  existingSongId: null
}

const LIVE: RecordingSearchResult = {
  mbid: '3a8c1e2f-0000-4000-8000-000000000001',
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: null,
  year: null,
  durationMs: null,
  disambiguation: 'live, 1986-07-12: Wembley Stadium',
  existingSongId: null
}

function summary(id: string, title: string, artist: string): SongSummary {
  return {
    id,
    kind: 'cover',
    title,
    artist,
    key: null,
    timeSignature: null,
    tempo: null,
    createdAt: NOW,
    updatedAt: NOW
  }
}

type Songs = SonaApi['songs']

interface StubOptions {
  recordings?: RecordingSearchResult[]
  searchRecordings?: Songs['searchRecordings']
  createCoverFromRecording?: Songs['createCoverFromRecording']
}

/** `window.sona.songs` simulado: busca, crea desde la grabación y devuelve la ficha. */
function stubSongs({
  recordings = [STUDIO, LIVE],
  searchRecordings = vi.fn<Songs['searchRecordings']>(() => Promise.resolve(ok({ recordings }))),
  createCoverFromRecording = vi.fn<Songs['createCoverFromRecording']>(
    (input: CreateCoverFromRecordingInput) =>
      Promise.resolve(ok(summary(SONG_ID, input.title, input.artist)))
  )
}: StubOptions = {}) {
  const getSheet = vi.fn(({ id }: { id: string }) =>
    Promise.resolve(ok(sheetFromSummary(summary(id, 'Bohemian Rhapsody', 'Queen'))))
  )
  vi.stubGlobal(
    'sona',
    createSonaMock({
      ai: aiChannels(),
      songs: { searchRecordings, createCoverFromRecording, ...sheetChannels(getSheet) }
    })
  )
  return { searchRecordings, createCoverFromRecording, getSheet }
}

/** Resultados de la búsqueda (el marco de la app tiene otras listas). */
function resultItems(): HTMLElement[] {
  return within(
    screen.getByRole('list', { name: /Canciones encontradas|Songs found/ })
  ).getAllByRole('listitem')
}

/** Región viva de la búsqueda (el marco de la app tiene otras). */
function searchStatus(): HTMLElement {
  return within(screen.getByRole('tabpanel')).getByRole('status')
}

async function openNewSong(locale?: 'en-GB') {
  const result = renderWithRouter('/new', locale ? { locale } : {})
  await screen.findByRole('heading', { level: 1 })
  return result
}

async function searchFor(
  user: Awaited<ReturnType<typeof openNewSong>>['user'],
  title: string,
  artist?: string
) {
  await user.type(screen.getByRole('textbox', { name: 'Título' }), title)
  if (artist) await user.type(screen.getByRole('textbox', { name: 'Artista (opcional)' }), artist)
  await user.click(screen.getByRole('button', { name: 'Buscar' }))
  await screen.findByRole('heading', { level: 2, name: 'Resultados' })
}

describe('P2 › Buscar el cover (H-020)', () => {
  it('empieza en la búsqueda, con el artista opcional y sin resultados todavía', async () => {
    stubSongs()
    await openNewSong()

    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveValue('')
    expect(screen.getByRole('textbox', { name: 'Artista (opcional)' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Introducir a mano' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(searchStatus()).toBeEmptyDOMElement()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('sin artista, busca solo por el título (sin la clave artist) y enseña los resultados (CA1)', async () => {
    const { searchRecordings } = stubSongs()
    const { user } = await openNewSong()

    await user.type(screen.getByRole('textbox', { name: 'Artista (opcional)' }), '   ')
    await searchFor(user, '  Bohemian Rhapsody ')

    expect(searchRecordings).toHaveBeenCalledExactlyOnceWith({ title: 'Bohemian Rhapsody' })
    const heading = screen.getByRole('heading', { level: 2, name: 'Resultados' })
    expect(heading).toHaveFocus()
    expect(searchStatus()).toHaveTextContent('2 resultados.')

    const items = resultItems()
    expect(items).toHaveLength(2)
    const studio = within(items[0]!)
    expect(studio.getByRole('heading', { level: 3, name: 'Bohemian Rhapsody' })).toBeTruthy()
    expect(studio.getByText('Queen')).toBeInTheDocument()
    expect(items[0]).toHaveTextContent('A Night at the Opera · 1975 · 5:54')
    // La duración se lee en palabras.
    expect(studio.getByText('5 minutos y 54 segundos')).toHaveClass('sr-only')
    // La versión en directo se distingue por la aclaración de MusicBrainz.
    expect(items[1]).toHaveTextContent('live, 1986-07-12: Wembley Stadium')

    const create = studio.getByRole('button', {
      name: 'Crear cover de «Bohemian Rhapsody», de Queen'
    })
    expect(create).toHaveAccessibleDescription(
      'A Night at the Opera · 1975 · 5 minutos y 54 segundos'
    )
    expect(screen.getByRole('link', { name: /MusicBrainz/ })).toHaveAttribute(
      'href',
      'https://musicbrainz.org'
    )
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('mientras busca se ve la ola de luz junto al texto, y se va al terminar (SONA-51)', async () => {
    let finish = (): void => undefined
    const searchRecordings = vi.fn<Songs['searchRecordings']>(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(ok({ recordings: [STUDIO] }))
        })
    )
    stubSongs({ searchRecordings })
    const { user } = await openNewSong()

    await searchFor(user, 'Bohemian Rhapsody')
    expect(searchStatus()).toHaveTextContent('Buscando…')
    expect(document.querySelector('[data-loader="wave"]')).toBeInTheDocument()

    finish()
    await waitFor(() => expect(searchStatus()).toHaveTextContent('1 resultado.'))
    expect(document.querySelector('[data-loader]')).not.toBeInTheDocument()
  })

  it('con artista, lo envía recortado', async () => {
    const { searchRecordings } = stubSongs()
    const { user } = await openNewSong()

    await searchFor(user, 'Bohemian Rhapsody', ' Queen ')

    expect(searchRecordings).toHaveBeenCalledExactlyOnceWith({
      title: 'Bohemian Rhapsody',
      artist: 'Queen'
    })
  })

  it('sin título no busca: marca el campo y lo enfoca', async () => {
    const { searchRecordings } = stubSongs()
    const { user } = await openNewSong()

    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    const title = screen.getByRole('textbox', { name: 'Título' })
    expect(title).toHaveFocus()
    expect(title).toHaveAccessibleDescription('Escribe el título.')
    expect(screen.getByRole('textbox', { name: 'Artista (opcional)' })).not.toHaveAttribute(
      'aria-invalid'
    )
    expect(searchRecordings).not.toHaveBeenCalled()
  })

  it('al elegir un resultado crea la canción con sus datos y abre su ficha (CA2)', async () => {
    const { createCoverFromRecording } = stubSongs()
    const { router, user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    await user.click(
      within(resultItems()[1]!).getByRole('button', {
        name: 'Crear cover de «Bohemian Rhapsody», de Queen'
      })
    )

    // Exactamente las seis claves del contrato, con los nulos (sin disambiguation ni existingSongId).
    expect(createCoverFromRecording).toHaveBeenCalledExactlyOnceWith({
      mbid: LIVE.mbid,
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: null,
      year: null,
      durationMs: null
    })
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })
    expect(h1).toHaveFocus()
    expect(router.state.location.pathname).toBe(`/library/songs/${SONG_ID}`)
  })

  it('mientras crea, solo el botón elegido está ocupado y los demás desactivados', async () => {
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof ok<SongSummary>>>()
    const createCoverFromRecording = vi.fn<Songs['createCoverFromRecording']>(() => promise)
    stubSongs({ createCoverFromRecording })
    const { user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    const [first, second] = resultItems()
    const chosen = within(first!).getByRole('button')
    await user.click(chosen)
    await user.click(chosen)

    expect(chosen).toHaveAttribute('aria-busy', 'true')
    expect(chosen).toHaveTextContent('Cargando…')
    expect(within(second!).getByRole('button')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled()
    expect(createCoverFromRecording).toHaveBeenCalledTimes(1)

    resolve(ok(summary(SONG_ID, 'Bohemian Rhapsody', 'Queen')))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })
    ).toBeInTheDocument()
  })

  it('si ya está en la librería, ofrece abrir su ficha en lugar de crearla (CA3)', async () => {
    const { createCoverFromRecording } = stubSongs({
      recordings: [{ ...STUDIO, existingSongId: EXISTING_ID }, LIVE]
    })
    const { router, user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    const first = within(resultItems()[0]!)
    expect(first.getByText('Ya está en tu librería.')).toBeInTheDocument()
    expect(first.queryByRole('button', { name: /Crear/ })).toBeNull()
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(
      first.getByRole('link', { name: 'Abrir su ficha: «Bohemian Rhapsody», de Queen' })
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/library/songs/${EXISTING_ID}`)
    expect(createCoverFromRecording).not.toHaveBeenCalled()
  })

  it('si otra la creó entre buscar y elegir (SONG_ALREADY_EXISTS), avisa y enfoca "Abrir su ficha"', async () => {
    const createCoverFromRecording = vi.fn<Songs['createCoverFromRecording']>(() =>
      Promise.resolve(err('SONG_ALREADY_EXISTS', { songId: EXISTING_ID }))
    )
    stubSongs({ createCoverFromRecording })
    const { router, user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    await user.click(within(resultItems()[0]!).getByRole('button'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Esta canción ya está en tu librería, así que no se ha creado otra.'
    )
    const open = within(alert).getByRole('link', {
      name: 'Abrir su ficha: «Bohemian Rhapsody», de Queen'
    })
    expect(open).toHaveFocus()
    // La fila también lo dice, sin volver a ofrecer crearla.
    const first = within(resultItems()[0]!)
    expect(first.getByText('Ya está en tu librería.')).toBeInTheDocument()
    expect(first.queryByRole('button', { name: /Crear/ })).toBeNull()
    expect(router.state.location.pathname).toBe('/new')
    await expectNoAxeViolations(document.body, { region: true })

    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(`/library/songs/${EXISTING_ID}`)
  })

  it('si crear falla por otro motivo, lo dice y deja intentarlo de nuevo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const createCoverFromRecording = vi
      .fn<Songs['createCoverFromRecording']>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockResolvedValue(ok(summary(SONG_ID, 'Bohemian Rhapsody', 'Queen')))
    stubSongs({ createCoverFromRecording })
    const { user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    const create = within(resultItems()[0]!).getByRole('button')
    await user.click(create)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(create).toHaveFocus()

    await user.click(create)
    expect(await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })).toBeTruthy()
  })

  it('sin resultados, lo anuncia y deja introducirla a mano con lo escrito (CA4)', async () => {
    stubSongs({ recordings: [] })
    const { user } = await openNewSong()
    await searchFor(user, 'Canción rarísima', 'Nadie')

    expect(searchStatus()).toHaveTextContent('No hay resultados para «Canción rarísima».')
    expect(screen.queryByRole('list', { name: 'Canciones encontradas' })).toBeNull()
    await expectNoAxeViolations(document.body, { region: true })

    const manualButtons = screen.getAllByRole('button', { name: 'Introducir a mano' })
    await user.click(manualButtons.at(-1)!)

    const title = screen.getByRole('textbox', { name: 'Título' })
    expect(title).toHaveFocus()
    expect(title).toHaveValue('Canción rarísima')
    expect(screen.getByRole('textbox', { name: 'Artista' })).toHaveValue('Nadie')
    expect(screen.getByRole('button', { name: 'Crear cover' })).toBeInTheDocument()

    // Y se puede volver a buscar, con lo escrito.
    await user.click(screen.getByRole('button', { name: 'Buscar la canción' }))
    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Artista (opcional)' })).toHaveValue('Nadie')
  })

  it.each([
    ['NETWORK_ERROR', 'No se ha podido conectar. Comprueba tu conexión a internet'],
    ['SERVICE_UNAVAILABLE', 'El servicio no está disponible ahora mismo.'],
    ['RATE_LIMITED', 'El servicio está saturado o ha recibido demasiadas peticiones.']
  ] as const)(
    'con %s, lo explica y deja reintentar o introducirla a mano (CA4)',
    async (code, text) => {
      const searchRecordings = vi
        .fn<Songs['searchRecordings']>()
        .mockResolvedValueOnce(err(code))
        .mockResolvedValue(ok({ recordings: [STUDIO] }))
      stubSongs({ searchRecordings })
      const { user } = await openNewSong()
      await searchFor(user, 'Bohemian Rhapsody')

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('No se ha podido buscar.')
      expect(alert).toHaveTextContent(text)
      expect(screen.getByRole('heading', { level: 2, name: 'Resultados' })).toHaveFocus()
      expect(within(alert).getByRole('button', { name: 'Introducir a mano' })).toBeInTheDocument()
      await expectNoAxeViolations(document.body, { region: true })

      await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
      expect(await screen.findByText('1 resultado.')).toBeInTheDocument()
      expect(searchRecordings).toHaveBeenCalledTimes(2)
      expect(searchRecordings).toHaveBeenLastCalledWith({ title: 'Bohemian Rhapsody' })
      expect(screen.getByRole('heading', { level: 2, name: 'Resultados' })).toHaveFocus()
    }
  )

  it('al reintentar, el aviso sigue a la vista y "Reintentar" queda ocupado; si vuelve a fallar, lo anuncia', async () => {
    const pending = Promise.withResolvers<ReturnType<typeof err<'NETWORK_ERROR'>>>()
    const searchRecordings = vi
      .fn<Songs['searchRecordings']>()
      .mockResolvedValueOnce(err('NETWORK_ERROR'))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValue(ok({ recordings: [STUDIO] }))
    stubSongs({ searchRecordings })
    const { user } = await openNewSong()
    await searchFor(user, 'Bohemian Rhapsody')

    const alert = await screen.findByRole('alert')
    expect(searchStatus()).toBeEmptyDOMElement()
    const retryButton = within(alert).getByRole('button', { name: 'Reintentar' })
    await user.click(retryButton)

    // Mientras busca: el mismo aviso, "Reintentar" ocupado y con el foco, "Buscar" desactivado.
    expect(screen.getByRole('alert')).toBe(alert)
    expect(retryButton).toHaveAttribute('aria-busy', 'true')
    expect(retryButton).toHaveTextContent('Cargando…')
    expect(retryButton).toBeEnabled()
    expect(retryButton).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled()
    expect(searchStatus()).toHaveTextContent('Buscando…')
    // Pulsarlo otra vez no lanza otra petición.
    await user.click(retryButton)
    expect(searchRecordings).toHaveBeenCalledTimes(2)
    await expectNoAxeViolations(document.body, { region: true })

    pending.resolve(err('NETWORK_ERROR'))
    expect(
      await within(searchStatus()).findByText(
        'Sigue sin poder buscarse. Puedes reintentarlo más tarde o introducirla a mano.'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBe(alert)
    expect(alert).toHaveTextContent('No se ha podido conectar.')
    expect(retryButton).not.toHaveAttribute('aria-busy')
    expect(retryButton).toHaveAccessibleName('Reintentar')
    expect(retryButton).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeEnabled()
    await expectNoAxeViolations(document.body, { region: true })

    // El siguiente reintento sale bien: resultados y foco al encabezado.
    await user.click(retryButton)
    expect(await within(searchStatus()).findByText('1 resultado.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Resultados' })).toHaveFocus()
    expect(resultItems()).toHaveLength(1)
    expect(searchRecordings).toHaveBeenCalledTimes(3)
  })

  it('al reintentar en inglés británico, también anuncia que sigue sin poder buscarse', async () => {
    stubSongs({ searchRecordings: () => Promise.resolve(err('NETWORK_ERROR')) })
    const { user } = await openNewSong('en-GB')

    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Bohemian Rhapsody')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    const alert = await screen.findByRole('alert')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(
      await within(searchStatus()).findByText(
        'The search still could not be completed. You can try again later or enter it manually.'
      )
    ).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('sin conexión, "Introducir a mano" lleva al formulario manual con lo escrito', async () => {
    stubSongs({ searchRecordings: () => Promise.resolve(err('NETWORK_ERROR')) })
    const { user } = await openNewSong()
    await searchFor(user, 'Yesterday', 'The Beatles')

    await user.click(
      within(await screen.findByRole('alert')).getByRole('button', { name: 'Introducir a mano' })
    )

    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveValue('Yesterday')
    expect(screen.getByRole('textbox', { name: 'Artista' })).toHaveValue('The Beatles')
  })

  it('si la promesa se rechaza (fallo del puente), muestra el mensaje genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubSongs({ searchRecordings: () => Promise.reject(new Error('puente')) })
    const { user } = await openNewSong()
    await searchFor(user, 'Yesterday')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
  })

  it('se usa entero con el teclado: buscar con Intro y crear desde el resultado', async () => {
    const { searchRecordings, createCoverFromRecording } = stubSongs({ recordings: [STUDIO] })
    const { user } = await openNewSong()

    screen.getByRole('heading', { level: 1 }).focus()
    await user.tab()
    expect(screen.getByRole('tab', { name: 'Cover' })).toHaveFocus()
    await user.tab()
    await user.tab()
    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveFocus()
    await user.keyboard('Bohemian Rhapsody{Enter}')
    expect(await screen.findByRole('heading', { level: 2, name: 'Resultados' })).toHaveFocus()
    expect(searchRecordings).toHaveBeenCalledTimes(1)

    await user.tab()
    expect(
      screen.getByRole('button', { name: 'Crear cover de «Bohemian Rhapsody», de Queen' })
    ).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(createCoverFromRecording).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { level: 1, name: 'Bohemian Rhapsody' })).toBeTruthy()
  })

  it('en inglés británico', async () => {
    stubSongs()
    const { user } = await openNewSong('en-GB')

    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Bohemian Rhapsody')
    expect(screen.getByRole('textbox', { name: 'Artist (optional)' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Results' })).toHaveFocus()
    expect(searchStatus()).toHaveTextContent('2 results.')
    expect(
      screen.getAllByRole('button', { name: 'Create cover of ‘Bohemian Rhapsody’ by Queen' })
    ).toHaveLength(2)
    expect(resultItems()[0]).toHaveTextContent('A Night at the Opera · 1975 · 5:54')
  })
})
