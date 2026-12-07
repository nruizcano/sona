import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Library, LibrarySong } from '@shared/domain/library'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'

const NOW = new Date('2026-12-07T12:00:00.000Z')

const COVER_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
const ORIGINAL_ID = '1c7d8b0f-4a2e-4d3c-8b9f-2a3e4d5c6b70'

/** Cover a mano, sin tonalidad ni arreglos («Solo ficha»): lo más reciente. */
const COVER: LibrarySong = {
  id: COVER_ID,
  kind: 'cover',
  title: 'Yesterday',
  artist: 'The Beatles',
  key: null,
  arrangementCount: 0,
  lastEditedAt: '2026-12-07T09:00:00.000Z',
  arrangements: []
}

/** Composición con dos arreglos (en M1 no hay arreglos: datos simulados para CA2). */
const ORIGINAL: LibrarySong = {
  id: ORIGINAL_ID,
  kind: 'original',
  title: 'Nana para Lucía',
  artist: null,
  key: { tonic: 'Eb', mode: 'major' },
  arrangementCount: 2,
  lastEditedAt: '2026-12-06T12:00:00.000Z',
  arrangements: [
    {
      id: '2d8e9c1a-5b3f-4e4d-9c0a-3b4f5e6d7c81',
      name: 'Versión sencilla',
      origin: 'created',
      key: { tonic: 'C', mode: 'major' },
      updatedAt: '2026-12-06T12:00:00.000Z'
    },
    {
      id: '3e9f0d2b-6c4a-4f5e-8d1b-4c5a6f7e8d92',
      name: 'nana.mid',
      origin: 'imported',
      key: null,
      updatedAt: '2026-11-20T12:00:00.000Z'
    }
  ]
}

const LIBRARY: Library = { songs: [COVER, ORIGINAL] }

type SonaList = Window['sona']['songs']['list']

function stubList(list: SonaList) {
  const spy = vi.fn(list)
  vi.stubGlobal('sona', createSonaMock({ songs: { list: spy } }))
  return spy
}

function songList(): HTMLElement {
  return screen.getByRole('list', { name: 'Canciones' })
}

/** Datos (término → valor) de un trozo de la lista, en orden. */
function factsOf(element: HTMLElement): [string, string][] {
  const terms = within(element).getAllByRole('term')
  return terms.map((term) => [term.textContent, term.nextElementSibling?.textContent ?? ''])
}

beforeEach(() => {
  // Solo `Date`: los temporizadores reales siguen (user-event los usa).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
  document.title = ''
})

describe('P1 Mi librería (SONA-25, H-010)', () => {
  it('CA1, CA3 y CA4: canciones en el orden de main, con sus datos y "Solo ficha"', async () => {
    const list = stubList(() => Promise.resolve(ok(LIBRARY)))
    renderWithRouter('/library')

    expect(screen.getByRole('heading', { level: 1, name: 'Mi librería' })).toBeInTheDocument()
    expect(await screen.findByRole('list', { name: 'Canciones' })).toBeInTheDocument()
    expect(list).toHaveBeenCalledExactlyOnceWith()
    expect(document.title).toBe('Mi librería · Sona')

    // CA4: el orden que llega de main, sin reordenar.
    const items = within(songList()).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const [cover, original] = items as [HTMLElement, HTMLElement]
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Yesterday', 'Nana para Lucía'])

    // CA1 y CA3: cover sin tonalidad ni arreglos.
    expect(within(cover).getByRole('link', { name: 'Yesterday' })).toHaveAttribute(
      'href',
      `/library/songs/${COVER_ID}`
    )
    expect(within(cover).getByText('The Beatles')).toBeInTheDocument()
    expect(factsOf(cover)).toEqual([
      ['Tipo', 'Cover'],
      ['Tonalidad original', '—Sin tonalidad'],
      ['Arreglos', 'Solo ficha'],
      ['Última edición', 'hace 3 horas']
    ])
    // La raya no se lee; se lee "Sin tonalidad".
    expect(within(cover).getByText('—')).toHaveAttribute('aria-hidden', 'true')
    expect(within(cover).getByText('Sin tonalidad')).toHaveClass('sr-only')
    expect(within(cover).getByText('hace 3 horas')).toHaveAttribute('datetime', COVER.lastEditedAt)
    // Sin arreglos no hay nada que desplegar.
    expect(within(cover).queryByRole('button')).not.toBeInTheDocument()

    // CA1: composición propia con tonalidad y arreglos.
    expect(within(original).getByText('Composición propia')).toBeInTheDocument()
    expect(factsOf(original).slice(0, 4)).toEqual([
      ['Tipo', 'Composición'],
      ['Tonalidad original', 'Mi♭ mayormi bemol mayor'],
      ['Arreglos', '2'],
      ['Última edición', 'ayer']
    ])
    expect(within(original).getByText('mi bemol mayor')).toHaveClass('sr-only')

    await expectNoAxeViolations(document.body, { region: true })
  })

  it('el título lleva a la ficha y el foco pasa a su <h1>', async () => {
    stubList(() => Promise.resolve(ok(LIBRARY)))
    const { router, user } = renderWithRouter('/library')

    await user.click(await screen.findByRole('link', { name: 'Yesterday' }))

    expect(router.state.location.pathname).toBe(`/library/songs/${COVER_ID}`)
    // La ficha empieza cargando (get no está simulado): su <h1> tiene el foco.
    expect(await screen.findByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('con canciones, "Nueva canción" en la cabecera lleva a /new', async () => {
    stubList(() => Promise.resolve(ok(LIBRARY)))
    const { router, user } = renderWithRouter('/library')
    await screen.findByRole('list', { name: 'Canciones' })

    const main = screen.getByRole('main')
    await user.click(within(main).getByRole('link', { name: 'Nueva canción' }))

    expect(router.state.location.pathname).toBe('/new')
  })

  it('CA2: los arreglos se despliegan y se pliegan con el teclado', async () => {
    stubList(() => Promise.resolve(ok(LIBRARY)))
    const { user } = renderWithRouter('/library')
    const title = await screen.findByRole('link', { name: 'Nana para Lucía' })
    const original = title.closest('li') as HTMLElement

    // Plegado: los arreglos no se ven.
    const toggle = within(original).getByRole('button', { name: 'Ver arreglos' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAccessibleDescription('Nana para Lucía')
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(panel).not.toBeNull()
    expect(panel).not.toBeVisible()
    expect(within(original).queryByRole('heading', { level: 3 })).not.toBeInTheDocument()

    // Tab desde el título llega al botón; Enter despliega.
    title.focus()
    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAccessibleName('Ocultar arreglos')
    expect(panel).toBeVisible()
    const arrangements = within(panel as HTMLElement).getAllByRole('listitem')
    expect(
      arrangements.map((item) => within(item).getByRole('heading', { level: 3 }).textContent)
    ).toEqual(['Versión sencilla', 'nana.mid'])
    expect(factsOf(arrangements[0] as HTMLElement)).toEqual([
      ['Origen', 'Arreglo'],
      ['Tonalidad', 'Do mayordo mayor'],
      ['Última edición', 'ayer']
    ])
    expect(factsOf(arrangements[1] as HTMLElement)).toEqual([
      ['Origen', 'Importada'],
      ['Tonalidad', '—Sin tonalidad'],
      ['Última edición', '20 nov 2026']
    ])
    // Los arreglos aún no se abren (P4 es M2): sin enlace.
    expect(within(panel as HTMLElement).queryByRole('link')).not.toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })

    // Espacio pliega; el foco sigue en el botón.
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    expect(panel).not.toBeVisible()
  })

  it('CA5: vacía, da la bienvenida y "Crea tu primera canción" lleva a /new', async () => {
    stubList(() => Promise.resolve(ok({ songs: [] })))
    const { router, user } = renderWithRouter('/library')

    expect(await screen.findByText('Te damos la bienvenida a Sona.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Canciones' })).not.toBeInTheDocument()
    const main = screen.getByRole('main')
    // Sin canciones, la única acción es la de la bienvenida.
    expect(within(main).queryByRole('link', { name: 'Nueva canción' })).not.toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(within(main).getByRole('link', { name: 'Crea tu primera canción' }))
    expect(router.state.location.pathname).toBe('/new')
  })

  it('mientras carga, el <h1> ya está y se dice que está cargando', async () => {
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof ok<Library>>>()
    stubList(() => promise)
    renderWithRouter('/library')

    const h1 = screen.getByRole('heading', { level: 1, name: 'Mi librería' })
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Cargando tus canciones…'
    )
    await expectNoAxeViolations(document.body, { region: true })

    resolve(ok(LIBRARY))
    expect(await screen.findByRole('list', { name: 'Canciones' })).toBeInTheDocument()
    expect(screen.queryByText('Cargando tus canciones…')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBe(h1)
  })

  it('con un error del sobre lo dice y "Reintentar" vuelve a cargar, con el foco en el <h1>', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const list = vi
      .fn<SonaList>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockResolvedValueOnce(ok(LIBRARY))
    stubList(list)
    const { user } = renderWithRouter('/library')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se ha podido cargar tu librería.')
    expect(alert).toHaveTextContent('Algo ha fallado. Vuelve a intentarlo.')
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Mi librería' })).toHaveFocus()
    expect(await screen.findByRole('list', { name: 'Canciones' })).toBeInTheDocument()
    expect(list).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('si la promesa se rechaza, muestra el error genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubList(() => Promise.reject(new Error('puente')))
    renderWithRouter('/library')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('en inglés británico', async () => {
    stubList(() => Promise.resolve(ok(LIBRARY)))
    const { user } = renderWithRouter('/library', { locale: 'en-GB' })

    expect(screen.getByRole('heading', { level: 1, name: 'My library' })).toBeInTheDocument()
    const songs = await screen.findByRole('list', { name: 'Songs' })
    const [cover, original] = within(songs).getAllByRole('listitem') as [HTMLElement, HTMLElement]
    expect(factsOf(cover)).toEqual([
      ['Type', 'Cover'],
      ['Original key', '—No key'],
      ['Arrangements', 'Song profile only'],
      ['Last edited', '3 hours ago']
    ])
    expect(within(original).getByText('Original composition')).toBeInTheDocument()
    expect(factsOf(original).slice(0, 4)).toEqual([
      ['Type', 'Composition'],
      ['Original key', 'E♭ majorE flat major'],
      ['Arrangements', '2'],
      ['Last edited', 'yesterday']
    ])
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'New song' })
    ).toBeInTheDocument()

    await user.click(within(original).getByRole('button', { name: 'Show arrangements' }))
    const toggle = within(original).getByRole('button', { name: 'Hide arrangements' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(within(original).getByText('Imported')).toBeInTheDocument()
    expect(within(original).getByText('20 Nov 2026')).toBeInTheDocument()
  })

  it('vacía, en inglés británico', async () => {
    stubList(() => Promise.resolve(ok({ songs: [] })))
    renderWithRouter('/library', { locale: 'en-GB' })

    expect(await screen.findByText('Welcome to Sona.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create your first song' })).toBeInTheDocument()
  })
})
