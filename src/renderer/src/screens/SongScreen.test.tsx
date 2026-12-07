import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SongSummary } from '@shared/domain/song'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'

const SONG_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
const NOW = '2026-12-07T10:00:00.000Z'

const COVER: SongSummary = {
  id: SONG_ID,
  kind: 'cover',
  title: 'Yesterday',
  artist: 'The Beatles',
  key: null,
  timeSignature: null,
  tempo: null,
  createdAt: NOW,
  updatedAt: NOW
}

const ORIGINAL: SongSummary = {
  ...COVER,
  kind: 'original',
  title: 'Nana para Lucía',
  artist: null,
  key: { tonic: 'Eb', mode: 'major' },
  timeSignature: { beats: 6, beatType: 8 },
  tempo: { bpm: 60 }
}

type SonaGet = Window['sona']['songs']['get']

function stubGet(get: SonaGet) {
  const spy = vi.fn(get)
  // Algunos tests empiezan en P1, que carga la librería: vacía.
  const list = () => Promise.resolve(ok({ songs: [] }))
  vi.stubGlobal('sona', createSonaMock({ songs: { get: spy, list } }))
  return spy
}

afterEach(() => {
  document.title = ''
})

describe('P3 ficha mínima (SONA-24)', () => {
  it('cover a mano: título, artista y aviso de que la ficha se completará', async () => {
    const get = stubGet(() => Promise.resolve(ok(COVER)))
    renderWithRouter(`/library/songs/${SONG_ID}`)

    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledExactlyOnceWith({ id: SONG_ID })
    expect(screen.getByText('The Beatles')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Todavía no hay más datos de esta canción. Podrás completar la ficha más adelante.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    expect(document.title).toBe('Yesterday · Sona')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('composición: tonalidad, compás y tempo formateados (♩. = 60 en 6/8)', async () => {
    stubGet(() => Promise.resolve(ok(ORIGINAL)))
    renderWithRouter(`/library/songs/${SONG_ID}`)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nana para Lucía' })
    ).toBeInTheDocument()
    expect(screen.getByText('Composición propia')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Datos musicales' })).toBeInTheDocument()
    const terms = screen.getAllByRole('term').map((term) => term.textContent)
    expect(terms).toEqual(['Tonalidad', 'Compás', 'Tempo'])
    const values = screen.getAllByRole('definition')
    // Texto visible y forma larga para lectores de pantalla.
    expect(values[0]).toHaveTextContent('Mi♭ mayor')
    expect(screen.getByText('mi bemol mayor')).toHaveClass('sr-only')
    expect(values[1]).toHaveTextContent('6/8')
    expect(screen.getByText('♩. = 60')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('negra con puntillo = 60')).toHaveClass('sr-only')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('en compases simples el tempo es ♩ = 90; con letras, la tonalidad en letras', async () => {
    stubGet(() =>
      Promise.resolve(
        ok({
          ...ORIGINAL,
          key: { tonic: 'F#', mode: 'minor' },
          timeSignature: { beats: 4, beatType: 4 },
          tempo: { bpm: 90 }
        })
      )
    )
    renderWithRouter(`/library/songs/${SONG_ID}`, { noteNaming: 'letters' })

    await screen.findByRole('heading', { level: 1, name: 'Nana para Lucía' })
    expect(screen.getByText('F♯ menor')).toBeInTheDocument()
    // La forma larga va siempre en solfeo (terminologia.md §1).
    expect(screen.getByText('fa sostenido menor')).toHaveClass('sr-only')
    expect(screen.getByText('♩ = 90')).toBeInTheDocument()
  })

  it('en inglés británico', async () => {
    stubGet(() => Promise.resolve(ok(ORIGINAL)))
    renderWithRouter(`/library/songs/${SONG_ID}`, { locale: 'en-GB' })

    await screen.findByRole('heading', { level: 1, name: 'Nana para Lucía' })
    expect(screen.getByText('Original composition')).toBeInTheDocument()
    expect(screen.getByText('E♭ major')).toBeInTheDocument()
    expect(screen.getByText('dotted crotchet = 60')).toBeInTheDocument()
  })

  it('mientras carga, el <h1> ya está', async () => {
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof ok<SongSummary>>>()
    stubGet(() => promise)
    renderWithRouter(`/library/songs/${SONG_ID}`)

    const h1 = await screen.findByRole('heading', { level: 1, name: 'Cargando canción…' })
    expect(document.title).toBe('Cargando canción… · Sona')

    resolve(ok(COVER))
    // Es el mismo elemento: si tenía el foco, no lo pierde.
    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBe(h1)
  })

  it('si no existe, lo dice y enlaza a Mi librería', async () => {
    stubGet(() => Promise.resolve(err('NOT_FOUND')))
    const { router, user } = renderWithRouter(`/library/songs/${SONG_ID}`)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
    ).toBeInTheDocument()
    expect(document.title).toBe('No se ha encontrado esta canción · Sona')
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('link', { name: 'Ir a Mi librería' }))
    expect(router.state.location.pathname).toBe('/library')
  })

  it('con un id que no es un UUID, no pregunta a main y dice que no existe', async () => {
    const get = stubGet(() => Promise.resolve(ok(COVER)))
    renderWithRouter('/library/songs/no-es-un-id')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
    ).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })

  it('con otro error, muestra el mensaje traducido', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubGet(() => Promise.resolve(err('INTERNAL')))
    renderWithRouter(`/library/songs/${SONG_ID}`)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha podido abrir la canción' })
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Algo ha fallado. Vuelve a intentarlo.')
    expect(screen.getByRole('link', { name: 'Ir a Mi librería' })).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si la promesa se rechaza, muestra el error genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubGet(() => Promise.reject(new Error('puente')))
    renderWithRouter(`/library/songs/${SONG_ID}`)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha podido abrir la canción' })
    ).toBeInTheDocument()
  })

  it('con la canción en el estado de navegación se pinta en seguida y se refresca con get', async () => {
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof err<'NOT_FOUND'>>>()
    stubGet(() => promise)
    const { router } = renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1, name: 'Mi librería' })

    await router.navigate(`/library/songs/${SONG_ID}`, { state: { song: COVER } })
    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toHaveFocus()

    // Lo guardado manda: si se borró, se dice.
    resolve(err('NOT_FOUND'))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta canción' })
    ).toBeInTheDocument()
  })

  it('ignora un estado de navegación que no es de esta canción', async () => {
    const { promise } = Promise.withResolvers<ReturnType<typeof ok<SongSummary>>>()
    stubGet(() => promise)
    const { router } = renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1, name: 'Mi librería' })

    await router.navigate(`/library/songs/${SONG_ID}`, {
      state: { song: { ...COVER, id: '1b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69' } }
    })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cargando canción…' })
    ).toBeInTheDocument()
  })
})
