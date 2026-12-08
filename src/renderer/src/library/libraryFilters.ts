import type { ArrangementOrigin } from '@shared/domain/arrangement'
import type { Library, LibraryArrangement, LibrarySong } from '@shared/domain/library'
import { normalizeForSearch, type SongKind } from '@shared/domain/song'
import type { KeyValue } from '@shared/domain/songFacts'
import { MODES } from '@shared/music/format'

/**
 * Filtros, búsqueda y orden de P1 Mi librería (SONA-26, H-011). Código puro:
 * la librería llega entera de `songs:list` y se filtra en el renderer.
 *
 * - **Origen** (CA1) mira los arreglos: "Arreglos" = la canción tiene al menos
 *   un arreglo `created`; "Importadas sin editar" = al menos uno `imported`. Al
 *   desplegar, solo se ven los arreglos de ese origen.
 * - **Tipo** (CA1): cover o composición.
 * - **Tonalidad** (CA1): la original de la canción o la de alguno de sus
 *   arreglos. "Sin tonalidad" = la canción no tiene ninguna (ni ella ni sus
 *   arreglos).
 * - **Búsqueda** (CA2): título o artista, con `normalizeForSearch` (sin
 *   mayúsculas ni tildes).
 * - Los filtros se combinan (todos a la vez).
 * - **Orden**: última edición (el que llega de `main`), título o artista.
 */

export type OriginFilter = 'all' | ArrangementOrigin
export type KindFilter = 'all' | SongKind
/** `'all'`, `'none'` (sin tonalidad) o una tonalidad codificada con `encodeKey` (`"Eb:major"`). */
export type KeyFilter = string
export type LibrarySort = 'lastEdited' | 'title' | 'artist'

export const ORIGIN_FILTERS = ['all', 'created', 'imported'] as const satisfies OriginFilter[]
export const KIND_FILTERS = ['all', 'cover', 'original'] as const satisfies KindFilter[]
export const LIBRARY_SORTS = ['lastEdited', 'title', 'artist'] as const satisfies LibrarySort[]

export const ALL_KEYS = 'all'
export const NO_KEY = 'none'

export interface LibraryFilters {
  /** Texto tal como lo escribe la usuaria (se normaliza al filtrar). */
  query: string
  origin: OriginFilter
  kind: KindFilter
  key: KeyFilter
  sort: LibrarySort
}

export const DEFAULT_LIBRARY_FILTERS: Readonly<LibraryFilters> = {
  query: '',
  origin: 'all',
  kind: 'all',
  key: ALL_KEYS,
  sort: 'lastEdited'
}

/** Lo que "Limpiar filtros" deja como estaba: todo menos el orden, que no filtra. */
export function clearedFilters(filters: LibraryFilters): LibraryFilters {
  return { ...DEFAULT_LIBRARY_FILTERS, sort: filters.sort }
}

/** Valor de una tonalidad en el `<select>`: `"Eb:major"`. */
export function encodeKey({ tonic, mode }: KeyValue): string {
  return `${tonic}:${mode}`
}

/** Tonalidades distintas de una canción: la original y las de sus arreglos. */
function songKeys(song: LibrarySong): Set<string> {
  const keys = new Set<string>()
  if (song.key) keys.add(encodeKey(song.key))
  for (const arrangement of song.arrangements) {
    if (arrangement.key) keys.add(encodeKey(arrangement.key))
  }
  return keys
}

const LETTER_PITCH_CLASS: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
}

/** Alteración de una tónica ASCII: `#` = +1, `##` = +2, `b` = −1, `bb` = −2. */
function alterOf(tonic: string): number {
  const accidental = tonic.slice(1)
  return accidental.startsWith('#') ? accidental.length : -accidental.length
}

function pitchClassOf(tonic: string): number {
  return ((LETTER_PITCH_CLASS[tonic.charAt(0)] ?? 0) + alterOf(tonic) + 12) % 12
}

/**
 * Orden de las tonalidades en el filtro, el mismo que al crear una composición
 * (`songs/songFacts.ts`): por modo (mayores, menores y luego los demás, en el
 * orden de `MODES`) y, dentro de cada modo, por altura desde do; de dos
 * enarmónicas, primero la de sostenidos.
 */
function compareKeys(a: KeyValue, b: KeyValue): number {
  return (
    MODES.indexOf(a.mode) - MODES.indexOf(b.mode) ||
    pitchClassOf(a.tonic) - pitchClassOf(b.tonic) ||
    alterOf(b.tonic) - alterOf(a.tonic)
  )
}

export interface LibraryKeyOptions {
  /** Tonalidades presentes en la librería, sin repetir y ordenadas. */
  keys: KeyValue[]
  /** Hay alguna canción sin ninguna tonalidad (ni la original ni la de sus arreglos). */
  hasSongsWithoutKey: boolean
}

/** Opciones del filtro de tonalidad: solo las que hay en la librería. */
export function libraryKeyOptions(library: Library): LibraryKeyOptions {
  const keys = new Map<string, KeyValue>()
  let hasSongsWithoutKey = false
  for (const song of library.songs) {
    const found = [song.key, ...song.arrangements.map((arrangement) => arrangement.key)].filter(
      (key): key is KeyValue => key !== null
    )
    if (found.length === 0) hasSongsWithoutKey = true
    for (const key of found) keys.set(encodeKey(key), { tonic: key.tonic, mode: key.mode })
  }
  return { keys: [...keys.values()].sort(compareKeys), hasSongsWithoutKey }
}

/**
 * Filtro de tonalidad efectivo: si la tonalidad guardada ya no está en la
 * librería (p. ej. se borró la canción), no filtra.
 */
export function effectiveKeyFilter(filters: LibraryFilters, options: LibraryKeyOptions): KeyFilter {
  if (filters.key === NO_KEY) return options.hasSongsWithoutKey ? NO_KEY : ALL_KEYS
  if (filters.key === ALL_KEYS) return ALL_KEYS
  return options.keys.some((key) => encodeKey(key) === filters.key) ? filters.key : ALL_KEYS
}

/** Canción que pasa los filtros, con los arreglos que se ven al desplegarla. */
export interface FilteredSong {
  song: LibrarySong
  /** Arreglos que cumplen el filtro de origen (todos si no lo hay), en el orden de `main`. */
  arrangements: LibraryArrangement[]
  /** Arreglos que el filtro de origen oculta. */
  hiddenArrangements: number
}

function matchesQuery(song: LibrarySong, query: string): boolean {
  if (query === '') return true
  if (normalizeForSearch(song.title).includes(query)) return true
  return song.artist !== null && normalizeForSearch(song.artist).includes(query)
}

function matchesKey(song: LibrarySong, key: KeyFilter): boolean {
  if (key === ALL_KEYS) return true
  const keys = songKeys(song)
  return key === NO_KEY ? keys.size === 0 : keys.has(key)
}

/** Igual que `main` (`library.ts`): por puntos de código sobre el texto normalizado. */
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function compareByTitle(a: LibrarySong, b: LibrarySong): number {
  return (
    compareText(normalizeForSearch(a.title), normalizeForSearch(b.title)) || compareText(a.id, b.id)
  )
}

/** Por artista; las composiciones propias (sin artista) al final. A igualdad, por título e id. */
function compareByArtist(a: LibrarySong, b: LibrarySong): number {
  if (a.artist === null || b.artist === null) {
    const nulls = Number(a.artist === null) - Number(b.artist === null)
    if (nulls !== 0) return nulls
  } else {
    const byArtist = compareText(normalizeForSearch(a.artist), normalizeForSearch(b.artist))
    if (byArtist !== 0) return byArtist
  }
  return compareByTitle(a, b)
}

/**
 * Aplica la búsqueda, los filtros y el orden. `key` debe ser el filtro
 * efectivo (`effectiveKeyFilter`). Con "Última edición" se respeta el orden
 * que llega de `main`.
 */
export function filterLibrary(library: Library, filters: LibraryFilters): FilteredSong[] {
  const query = normalizeForSearch(filters.query)
  const result: FilteredSong[] = []
  for (const song of library.songs) {
    if (filters.kind !== 'all' && song.kind !== filters.kind) continue
    if (!matchesQuery(song, query)) continue
    if (!matchesKey(song, filters.key)) continue
    const arrangements =
      filters.origin === 'all'
        ? song.arrangements
        : song.arrangements.filter((arrangement) => arrangement.origin === filters.origin)
    if (filters.origin !== 'all' && arrangements.length === 0) continue
    result.push({
      song,
      arrangements,
      hiddenArrangements: song.arrangements.length - arrangements.length
    })
  }
  if (filters.sort === 'title') result.sort((a, b) => compareByTitle(a.song, b.song))
  if (filters.sort === 'artist') result.sort((a, b) => compareByArtist(a.song, b.song))
  return result
}
