import { describe, expect, it } from 'vitest'
import type { Library, LibraryArrangement, LibrarySong } from '@shared/domain/library'
import {
  ALL_KEYS,
  clearedFilters,
  DEFAULT_LIBRARY_FILTERS,
  effectiveKeyFilter,
  filterLibrary,
  libraryKeyOptions,
  NO_KEY,
  type LibraryFilters
} from './libraryFilters'

function arrangement(
  id: string,
  origin: LibraryArrangement['origin'],
  key: LibraryArrangement['key'] = null
): LibraryArrangement {
  return { id, name: `Arreglo ${id}`, origin, key, updatedAt: '2026-12-01T00:00:00.000Z' }
}

function song(
  id: string,
  title: string,
  artist: string | null,
  extra: Partial<LibrarySong> = {}
): LibrarySong {
  const arrangements = extra.arrangements ?? []
  return {
    id,
    kind: artist === null ? 'original' : 'cover',
    title,
    artist,
    key: null,
    lastEditedAt: '2026-12-01T00:00:00.000Z',
    ...extra,
    arrangements,
    arrangementCount: arrangements.length
  }
}

// Ids con el orden de desempate a la vista (a < b < c…).
const ROSA = song('a', 'Canción de Rosa', 'Ñu Álvarez', {
  key: { tonic: 'Eb', mode: 'major' },
  arrangements: [arrangement('a1', 'created', { tonic: 'C', mode: 'major' })]
})
const ZEBRA = song('b', 'Zebra', 'ABBA', {
  arrangements: [
    arrangement('b1', 'imported', { tonic: 'A', mode: 'minor' }),
    arrangement('b2', 'created')
  ]
})
const NANA = song('c', 'Ábaco', null, { key: { tonic: 'C', mode: 'major' } })
const BARE = song('d', 'canción de rosa', 'Beatles')

/** Orden de `main` (última edición): el del array. */
const LIBRARY: Library = { songs: [ZEBRA, ROSA, NANA, BARE] }

function ids(filters: Partial<LibraryFilters>): string[] {
  return filterLibrary(LIBRARY, { ...DEFAULT_LIBRARY_FILTERS, ...filters }).map(
    ({ song }) => song.id
  )
}

describe('filterLibrary', () => {
  it('sin filtros, todas en el orden de main y con todos sus arreglos', () => {
    const result = filterLibrary(LIBRARY, DEFAULT_LIBRARY_FILTERS)
    expect(result.map(({ song }) => song.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(result[0]?.arrangements).toBe(ZEBRA.arrangements)
    expect(result.every(({ hiddenArrangements }) => hiddenArrangements === 0)).toBe(true)
  })

  it('CA2: busca en el título sin distinguir mayúsculas ni tildes', () => {
    expect(ids({ query: 'CANCION' })).toEqual(['a', 'd'])
    expect(ids({ query: 'abaco' })).toEqual(['c'])
    expect(ids({ query: '  zébra ' })).toEqual(['b'])
  })

  it('CA2: busca en el artista sin distinguir mayúsculas ni tildes (ñ = n)', () => {
    expect(ids({ query: 'nu alvarez' })).toEqual(['a'])
    expect(ids({ query: 'beatles' })).toEqual(['d'])
    // Las composiciones propias no tienen artista: "Composición propia" no se busca.
    expect(ids({ query: 'composicion' })).toEqual([])
  })

  it('CA1: filtra por tipo', () => {
    expect(ids({ kind: 'cover' })).toEqual(['b', 'a', 'd'])
    expect(ids({ kind: 'original' })).toEqual(['c'])
  })

  it('CA1: filtra por origen y deja solo los arreglos de ese origen', () => {
    const created = filterLibrary(LIBRARY, { ...DEFAULT_LIBRARY_FILTERS, origin: 'created' })
    expect(created.map(({ song }) => song.id)).toEqual(['b', 'a'])
    expect(created[0]?.arrangements.map(({ id }) => id)).toEqual(['b2'])
    expect(created[0]?.hiddenArrangements).toBe(1)
    expect(created[1]?.hiddenArrangements).toBe(0)

    const imported = filterLibrary(LIBRARY, { ...DEFAULT_LIBRARY_FILTERS, origin: 'imported' })
    expect(imported.map(({ song }) => song.id)).toEqual(['b'])
    expect(imported[0]?.arrangements.map(({ id }) => id)).toEqual(['b1'])
  })

  it('CA1: filtra por tonalidad, la original o la de algún arreglo', () => {
    expect(ids({ key: 'C:major' })).toEqual(['a', 'c'])
    expect(ids({ key: 'Eb:major' })).toEqual(['a'])
    expect(ids({ key: 'A:minor' })).toEqual(['b'])
    // Sin tonalidad: ni la canción ni sus arreglos tienen.
    expect(ids({ key: NO_KEY })).toEqual(['d'])
  })

  it('CA1: los filtros y la búsqueda se combinan', () => {
    expect(ids({ kind: 'cover', key: 'C:major' })).toEqual(['a'])
    expect(ids({ origin: 'created', query: 'rosa' })).toEqual(['a'])
    expect(ids({ origin: 'imported', kind: 'original' })).toEqual([])
    expect(ids({ query: 'rosa', key: NO_KEY })).toEqual(['d'])
  })

  it('ordena por título normalizado y desempata por id', () => {
    expect(ids({ sort: 'title' })).toEqual(['c', 'a', 'd', 'b'])
  })

  it('ordena por artista normalizado, con las composiciones propias al final', () => {
    expect(ids({ sort: 'artist' })).toEqual(['b', 'd', 'a', 'c'])
  })

  it('el orden se aplica después de filtrar', () => {
    expect(ids({ sort: 'title', kind: 'cover' })).toEqual(['a', 'd', 'b'])
  })
})

describe('libraryKeyOptions', () => {
  it('solo las tonalidades de la librería, sin repetir, mayores y luego menores, por altura', () => {
    const options = libraryKeyOptions(LIBRARY)
    expect(options.keys).toEqual([
      { tonic: 'C', mode: 'major' },
      { tonic: 'Eb', mode: 'major' },
      { tonic: 'A', mode: 'minor' }
    ])
    expect(options.hasSongsWithoutKey).toBe(true)
  })

  it('de dos enarmónicas, primero la de sostenidos', () => {
    const library: Library = {
      songs: [
        song('a', 'Uno', 'X', { key: { tonic: 'Db', mode: 'major' } }),
        song('b', 'Dos', 'X', { key: { tonic: 'C#', mode: 'major' } }),
        song('c', 'Tres', 'X', { key: { tonic: 'D', mode: 'dorian' } }),
        song('d', 'Cuatro', 'X', { key: { tonic: 'D', mode: 'minor' } })
      ]
    }
    expect(libraryKeyOptions(library)).toEqual({
      keys: [
        { tonic: 'C#', mode: 'major' },
        { tonic: 'Db', mode: 'major' },
        { tonic: 'D', mode: 'minor' },
        { tonic: 'D', mode: 'dorian' }
      ],
      hasSongsWithoutKey: false
    })
  })

  it('librería sin tonalidades', () => {
    expect(libraryKeyOptions({ songs: [BARE] })).toEqual({ keys: [], hasSongsWithoutKey: true })
  })
})

describe('effectiveKeyFilter', () => {
  const options = libraryKeyOptions(LIBRARY)

  it('mantiene una tonalidad que está en la librería', () => {
    expect(effectiveKeyFilter({ ...DEFAULT_LIBRARY_FILTERS, key: 'Eb:major' }, options)).toBe(
      'Eb:major'
    )
    expect(effectiveKeyFilter({ ...DEFAULT_LIBRARY_FILTERS, key: NO_KEY }, options)).toBe(NO_KEY)
  })

  it('si ya no está (p. ej. se borró la canción), no filtra', () => {
    expect(effectiveKeyFilter({ ...DEFAULT_LIBRARY_FILTERS, key: 'F#:minor' }, options)).toBe(
      ALL_KEYS
    )
    expect(
      effectiveKeyFilter(
        { ...DEFAULT_LIBRARY_FILTERS, key: NO_KEY },
        { keys: [], hasSongsWithoutKey: false }
      )
    ).toBe(ALL_KEYS)
  })
})

describe('clearedFilters', () => {
  it('quita la búsqueda y los filtros, pero conserva el orden (no filtra)', () => {
    const filters: LibraryFilters = {
      query: 'x',
      origin: 'imported',
      kind: 'cover',
      key: 'C:major',
      sort: 'artist'
    }
    expect(clearedFilters(filters)).toEqual({ ...DEFAULT_LIBRARY_FILTERS, sort: 'artist' })
  })
})
