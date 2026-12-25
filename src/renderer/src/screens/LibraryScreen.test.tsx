import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Library, LibrarySong } from '@shared/domain/library'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { sheetChannels } from '../test/songSheet'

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
  // La ficha (P3) se queda cargando: basta para comprobar la navegación.
  const sheet = sheetChannels(() => new Promise(() => undefined))
  vi.stubGlobal('sona', createSonaMock({ songs: { list: spy, ...sheet } }))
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
    expect(within(cover).queryByRole('button', { name: /arreglos$/ })).not.toBeInTheDocument()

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
    // La ficha empieza cargando: su <h1> tiene el foco.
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
    // El nombre abre el arreglo en el espacio de trabajo (SONA-60).
    expect(
      within(panel as HTMLElement)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(ORIGINAL.arrangements.map(({ id }) => `/library/arrangements/${id}`))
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

/** Cover en la menor, el más antiguo: para combinar filtros y ordenar. */
const AGUAS: LibrarySong = {
  id: '4fa01e3c-7d5b-4a6f-9e2c-5d6b7a8f9ea3',
  kind: 'cover',
  title: 'Águas de março',
  artist: 'Elis Regina',
  key: { tonic: 'A', mode: 'minor' },
  arrangementCount: 0,
  lastEditedAt: '2026-10-01T12:00:00.000Z',
  arrangements: []
}

const FILTER_LIBRARY: Library = { songs: [COVER, ORIGINAL, AGUAS] }

function main(): HTMLElement {
  return screen.getByRole('main')
}

function resultsStatus(): HTMLElement {
  // Detrás va, oculta, la de las acciones con los arreglos.
  return within(main()).getAllByRole('status')[0]!
}

/** Títulos (`<h2>`) de las canciones que se ven, en orden. */
function visibleTitles(): string[] {
  return within(main())
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
}

async function renderFilters(library: Library = FILTER_LIBRARY, locale?: 'en-GB') {
  stubList(() => Promise.resolve(ok(library)))
  const result = renderWithRouter('/library', locale ? { locale } : {})
  await screen.findByRole('list', { name: locale ? 'Songs' : 'Canciones' })
  return result
}

describe('P1 Mi librería: filtros y búsqueda (SONA-26, H-011)', () => {
  it('muestra la búsqueda, los filtros y el orden con etiqueta visible, y el número de canciones', async () => {
    await renderFilters()

    const search = screen.getByRole('search', { name: 'Buscar y filtrar' })
    expect(
      within(search).getByRole('searchbox', { name: 'Buscar por título o artista' })
    ).toHaveValue('')
    const origin = within(search).getByRole('combobox', { name: 'Origen' })
    expect(origin).toHaveValue('all')
    expect(
      within(origin)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Todos', 'Arreglos', 'Importadas sin editar'])
    const kind = within(search).getByRole('combobox', { name: 'Tipo' })
    expect(
      within(kind)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Todos', 'Covers', 'Composiciones'])
    // Tonalidad: solo las que hay (originales y de arreglos), con el nombre de la app.
    const key = within(search).getByRole('combobox', { name: 'Tonalidad' })
    expect(
      within(key)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Todas', 'Do mayor', 'Mi♭ mayor', 'La menor', 'Sin tonalidad'])
    // El nombre accesible es la forma larga.
    expect(within(key).getByRole('option', { name: 'mi bemol mayor' })).toHaveValue('Eb:major')
    const sort = within(search).getByRole('combobox', { name: 'Ordenar por' })
    expect(sort).toHaveValue('lastEdited')
    expect(
      within(sort)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Última edición', 'Título', 'Artista'])

    expect(resultsStatus()).toHaveTextContent('3 canciones')
    expect(visibleTitles()).toEqual(['Yesterday', 'Nana para Lucía', 'Águas de março'])
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('CA2: busca por título sin mayúsculas ni tildes y anuncia el resultado', async () => {
    const { user } = await renderFilters()
    const search = screen.getByRole('searchbox', { name: 'Buscar por título o artista' })

    await user.type(search, 'AGUAS DE MARCO')
    expect(visibleTitles()).toEqual(['Águas de março'])
    // La región viva se actualiza al dejar de escribir, con el plural correcto.
    await within(main()).findByText('1 canción')
    expect(resultsStatus()).toHaveTextContent('1 canción')

    await user.clear(search)
    await user.type(search, 'lucia')
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
  })

  it('CA2: busca por artista sin mayúsculas ni tildes', async () => {
    const { user } = await renderFilters()
    const search = screen.getByRole('searchbox', { name: 'Buscar por título o artista' })

    await user.type(search, 'élis REGINA')
    expect(visibleTitles()).toEqual(['Águas de março'])

    await user.clear(search)
    await user.type(search, 'the beatles')
    expect(visibleTitles()).toEqual(['Yesterday'])
  })

  it('CA1: filtra por tipo', async () => {
    const { user } = await renderFilters()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'Composiciones')
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'Covers')
    expect(visibleTitles()).toEqual(['Yesterday', 'Águas de março'])
  })

  it('CA1: filtra por origen y al desplegar solo se ven los arreglos de ese origen', async () => {
    const { user } = await renderFilters()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Origen' }), 'Arreglos')
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
    const nana = screen.getByRole('link', { name: 'Nana para Lucía' }).closest('li') as HTMLElement
    // El dato "Arreglos" sigue diciendo cuántos tiene en total.
    expect(factsOf(nana)[2]).toEqual(['Arreglos', '2'])
    await user.click(within(nana).getByRole('button', { name: 'Ver arreglos' }))
    expect(
      within(nana)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(['Versión sencilla'])
    expect(within(nana).getByText('1 arreglo oculto por el filtro de origen.')).toBeVisible()
    await expectNoAxeViolations(document.body, { region: true })

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Origen' }),
      'Importadas sin editar'
    )
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
    const imported = screen
      .getByRole('link', { name: 'Nana para Lucía' })
      .closest('li') as HTMLElement
    // Es la misma canción: sigue desplegada y ahora solo enseña la importada.
    expect(within(imported).getByRole('button', { name: 'Ocultar arreglos' })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
    expect(
      within(imported)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(['nana.mid'])
  })

  it('CA1: filtra por tonalidad (original o de un arreglo) y sin tonalidad', async () => {
    const { user } = await renderFilters()
    const key = screen.getByRole('combobox', { name: 'Tonalidad' })

    // Do mayor solo es la tonalidad de un arreglo de la nana.
    await user.selectOptions(key, 'C:major')
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
    await user.selectOptions(key, 'A:minor')
    expect(visibleTitles()).toEqual(['Águas de março'])
    await user.selectOptions(key, 'Sin tonalidad')
    expect(visibleTitles()).toEqual(['Yesterday'])
  })

  it('CA1: los filtros y la búsqueda se combinan', async () => {
    const { user } = await renderFilters()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'Covers')
    await user.type(screen.getByRole('searchbox'), 'a')
    expect(visibleTitles()).toEqual(['Yesterday', 'Águas de março'])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tonalidad' }), 'A:minor')
    expect(visibleTitles()).toEqual(['Águas de março'])
  })

  it('ordena por última edición (main), título o artista', async () => {
    const { user } = await renderFilters()
    const sort = screen.getByRole('combobox', { name: 'Ordenar por' })

    await user.selectOptions(sort, 'Título')
    expect(visibleTitles()).toEqual(['Águas de março', 'Nana para Lucía', 'Yesterday'])
    // Por artista; las composiciones propias, al final.
    await user.selectOptions(sort, 'Artista')
    expect(visibleTitles()).toEqual(['Águas de março', 'Yesterday', 'Nana para Lucía'])
    await user.selectOptions(sort, 'Última edición')
    expect(visibleTitles()).toEqual(['Yesterday', 'Nana para Lucía', 'Águas de março'])
  })

  it('CA3: sin resultados, "Limpiar filtros" quita búsqueda y filtros (no el orden) y lleva el foco a la búsqueda', async () => {
    const { user } = await renderFilters()
    const search = screen.getByRole('searchbox', { name: 'Buscar por título o artista' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), 'Título')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'Composiciones')
    await user.type(search, 'zzz')

    expect(screen.queryByRole('list', { name: 'Canciones' })).not.toBeInTheDocument()
    await within(main()).findByText('Ninguna canción coincide con tu búsqueda y los filtros.')
    expect(resultsStatus()).toHaveTextContent(
      'Ninguna canción coincide con tu búsqueda y los filtros.'
    )
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))

    expect(search).toHaveFocus()
    expect(search).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Tipo' })).toHaveValue('all')
    expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('title')
    expect(visibleTitles()).toEqual(['Águas de março', 'Nana para Lucía', 'Yesterday'])
    expect(await within(main()).findByText('3 canciones')).toBe(resultsStatus())
  })

  it('CA1: en M1 (sin arreglos), elegir un origen deja la lista vacía con "Limpiar filtros"', async () => {
    const { user } = await renderFilters({ songs: [COVER, AGUAS] })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Origen' }), 'Arreglos')
    expect(visibleTitles()).toEqual([])
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument()
  })

  it('CA4: los filtros se mantienen al ir a otra pantalla y volver', async () => {
    const { router, user } = await renderFilters()

    await user.type(screen.getByRole('searchbox'), 'nana')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo' }), 'Composiciones')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ordenar por' }), 'Artista')

    await user.click(screen.getByRole('link', { name: 'Nana para Lucía' }))
    expect(router.state.location.pathname).toBe(`/library/songs/${ORIGINAL_ID}`)
    // La lista sigue al lado de la ficha, con sus filtros (SONA-54).
    expect(screen.getByRole('searchbox')).toHaveValue('nana')

    await act(() => router.navigate('/new'))
    expect(screen.queryByRole('search')).not.toBeInTheDocument()

    await act(() => router.navigate('/library'))
    await screen.findByRole('list', { name: 'Canciones' })
    expect(screen.getByRole('searchbox')).toHaveValue('nana')
    expect(screen.getByRole('combobox', { name: 'Tipo' })).toHaveValue('original')
    expect(screen.getByRole('combobox', { name: 'Ordenar por' })).toHaveValue('artist')
    expect(visibleTitles()).toEqual(['Nana para Lucía'])
    // Al volver no hay nada nuevo que anunciar: el número ya está.
    expect(resultsStatus()).toHaveTextContent('1 canción')
  })

  it('CA4: se mantienen al desmontar la pantalla y volver a montarla', async () => {
    const { user, unmount } = await renderFilters()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tonalidad' }), 'Sin tonalidad')
    unmount()

    await renderFilters()
    expect(screen.getByRole('combobox', { name: 'Tonalidad' })).toHaveValue('none')
    expect(visibleTitles()).toEqual(['Yesterday'])
  })

  it('con el teclado: Tab recorre la búsqueda, los filtros y el orden en orden visual', async () => {
    const { user } = await renderFilters()
    const h1 = screen.getByRole('heading', { level: 1 })
    h1.focus()

    await user.tab()
    expect(within(main()).getByRole('link', { name: 'Nueva canción' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('searchbox')).toHaveFocus()
    await user.keyboard('yesterday')
    expect(visibleTitles()).toEqual(['Yesterday'])
    for (const name of ['Origen', 'Tipo', 'Tonalidad', 'Ordenar por']) {
      await user.tab()
      expect(screen.getByRole('combobox', { name })).toHaveFocus()
    }
    // Enter en la búsqueda no envía nada ni cambia de pantalla.
    screen.getByRole('searchbox').focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('searchbox')).toHaveValue('yesterday')
    expect(visibleTitles()).toEqual(['Yesterday'])
  })

  it('sin ninguna tonalidad en la librería, no se muestra el filtro de tonalidad', async () => {
    await renderFilters({ songs: [COVER] })
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Tonalidad' })).not.toBeInTheDocument()
    expect(resultsStatus()).toHaveTextContent('1 canción')
  })

  it('vacía, sin búsqueda ni filtros', async () => {
    stubList(() => Promise.resolve(ok({ songs: [] })))
    renderWithRouter('/library')
    await screen.findByText('Te damos la bienvenida a Sona.')
    expect(screen.queryByRole('search')).not.toBeInTheDocument()
    expect(within(main()).queryByRole('status')).not.toBeInTheDocument()
  })

  it('en inglés británico', async () => {
    const { user } = await renderFilters(FILTER_LIBRARY, 'en-GB')

    expect(screen.getByRole('search', { name: 'Search and filter' })).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search by title or artist' })).toBeInTheDocument()
    const key = screen.getByRole('combobox', { name: 'Key' })
    expect(
      within(key)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['All', 'C major', 'E♭ major', 'A minor', 'No key'])
    expect(resultsStatus()).toHaveTextContent('3 songs')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Origin' }), 'Arrangements')
    const nana = screen.getByRole('link', { name: 'Nana para Lucía' }).closest('li') as HTMLElement
    await user.click(within(nana).getByRole('button', { name: 'Show arrangements' }))
    expect(within(nana).getByText('1 arrangement hidden by the origin filter.')).toBeVisible()
    await within(main()).findByText('1 song')

    await user.type(screen.getByRole('searchbox'), 'zzz')
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(await within(main()).findByText('3 songs')).toBe(resultsStatus())
  })
})
