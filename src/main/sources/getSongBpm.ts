/**
 * Cliente de GetSongBPM (ADR 0001 D5): tonalidad, tempo y compás de una canción.
 *
 * Requiere clave (`getSongBpmApiKey` del almacén de secretos). Sin clave, el
 * cliente lanza `NO_API_KEY` **sin llamar a la red**. La clave va en la
 * cabecera `X-API-KEY` (nunca en la URL), y no forma parte de la clave de caché
 * ni de la procedencia.
 *
 * Condiciones: uso gratuito con **enlace visible a GetSongBPM.com** (ya está en
 * «Acerca de», SONA-33) y base de datos CC BY 4.0. La procedencia de cada dato
 * guarda la página de la canción en getsongbpm.com.
 *
 * Comprobado con la clave real (2026-12-22, SONA-34):
 * - Base `https://api.getsong.co/`; `GET /search/?type=both&lookup=song:<título> artist:<artista>`
 *   y `GET /song/?id=<id>`; clave en la cabecera `X-API-KEY`.
 * - `search` es una lista de `{ id, title, uri, tempo, time_sig, key_of, artist: { name, … } }`.
 *   Filtra por artista: con otro artista no devuelve la canción.
 * - Sin resultados: HTTP 200 con `{ search: { error: 'no result' } }` (y
 *   `{ song: { error: 'no result' } }` si el id no existe).
 * - Clave no válida o ausente: HTTP 401 con `{ error: 'Invalid API Key, or inactive.' }`
 *   o `{ error: 'API Key is missing.' }`.
 * - `tempo` llega como número (la documentación lo muestra como texto: se
 *   aceptan los dos) y puede faltar, igual que `time_sig`.
 * - `key_of` se ha visto **siempre con sostenidos** («A♯» para si♭ mayor): se
 *   reescribe con la armadura más sencilla (`parseGetSongBpmKey`).
 * - No envía cabeceras de límite de peticiones. Se mantiene por prudencia una
 *   cola de 1 petición cada 0,5 s.
 */
import * as z from 'zod'
import { normalizeForSearch } from '@shared/domain/song'
import {
  keyFifths,
  KeyValueSchema,
  TempoValueSchema,
  TimeSignatureValueSchema,
  type KeySignatureMode,
  type KeyValue,
  type TempoValue,
  type TimeSignatureValue
} from '@shared/domain/songFacts'
import { buildCacheKey, normalizeCacheText, readThrough, type ApiCache } from './cache'
import { SourceError } from './errors'
import { createHttpJsonClient, type FetchLike } from './http'
import { sanitizeSourceUrl, type Sourced } from './provenance'
import { createRateLimiter, type RateLimiter } from './rateLimiter'

export const GETSONGBPM_API_URL = 'https://api.getsong.co/'
export const GETSONGBPM_WEB_URL = 'https://getsongbpm.com/'
/** La API no indica su límite; valor prudente. */
export const GETSONGBPM_MIN_INTERVAL_MS = 500

/** Datos musicales de una canción en GetSongBPM, en el vocabulario de la ficha. */
export interface GetSongBpmFacts {
  /** Id de la canción en GetSongBPM. */
  songId: string
  title: string
  artist: string | null
  /** `null` si falta o no se entiende. */
  key: KeyValue | null
  tempo: TempoValue | null
  timeSignature: TimeSignatureValue | null
}

export interface SongLookup {
  title: string
  artist: string
}

export interface GetSongBpmClient {
  /**
   * Busca la canción y devuelve sus datos musicales.
   * @throws SourceError (`NO_API_KEY` sin llamar a la red si no hay clave).
   */
  findSong(lookup: SongLookup): Promise<Sourced<GetSongBpmFacts>>
}

// --- Esquemas de las respuestas ----------------------------------------------

const IdSchema = z.union([z.string().min(1), z.number().int()]).transform(String)
const ArtistSchema = z.object({ name: z.string(), uri: z.string().nullish() })
/** Error en el cuerpo de una respuesta HTTP 200 (`{ error: 'no result' }`). */
const BodyErrorSchema = z.object({ error: z.string() })

const SearchItemSchema = z.object({
  id: IdSchema,
  title: z.string(),
  uri: z.string().nullish(),
  artist: ArtistSchema.nullish()
})
type SearchItem = z.infer<typeof SearchItemSchema>

export const SearchResponseSchema = z.object({
  search: z.union([z.array(SearchItemSchema), BodyErrorSchema]).optional(),
  error: z.string().optional()
})

const SongSchema = z.object({
  id: IdSchema,
  title: z.string(),
  uri: z.string().nullish(),
  tempo: z.union([z.string(), z.number()]).nullish(),
  time_sig: z.string().nullish(),
  key_of: z.string().nullish(),
  artist: ArtistSchema.nullish()
})
type Song = z.infer<typeof SongSchema>

export const SongResponseSchema = z.object({
  song: z.union([SongSchema, BodyErrorSchema]).optional(),
  error: z.string().optional()
})

// --- Conversión ---------------------------------------------------------------

/** Tónicas con dos escrituras habituales: sostenido → bemol. */
const FLAT_SPELLING: Readonly<Record<string, string>> = {
  'C#': 'Db',
  'D#': 'Eb',
  'F#': 'Gb',
  'G#': 'Ab',
  'A#': 'Bb'
}

/**
 * GetSongBPM escribe las tónicas con sostenidos. Se pasa a bemol solo si así la
 * armadura tiene menos alteraciones: la♯ mayor (10 ♯) → si♭ mayor (2 ♭). En un
 * empate (fa♯ mayor, re♯ menor: 6 y 6) se respeta la fuente.
 */
function simplestTonic(tonic: string, mode: KeySignatureMode): string {
  const flat = FLAT_SPELLING[tonic]
  if (flat === undefined) return tonic
  const sharpFifths = keyFifths(tonic, mode)
  const flatFifths = keyFifths(flat, mode)
  if (sharpFifths === null || flatFifths === null) return tonic
  return Math.abs(flatFifths) < Math.abs(sharpFifths) ? flat : tonic
}

/**
 * `key_of` → tonalidad de la ficha (tónica en ASCII + modo). Acepta `Em`,
 * `C#m`, `C♯m`, `Db`, `D♭ major`, `F# minor` y enarmónicos `C#/Db` (se toma el
 * primero), y la escribe con la armadura más sencilla. `null` si no se entiende.
 */
export function parseGetSongBpmKey(raw: string | null | undefined): KeyValue | null {
  if (!raw) return null
  const text = (raw.split('/')[0] ?? '').replaceAll('♯', '#').replaceAll('♭', 'b').trim()
  const match = /^([A-Ga-g])([#b]?)\s*([A-Za-z]*)$/.exec(text)
  if (!match) return null
  const [, letter = '', accidental = '', modeText = ''] = match
  const modeWord = modeText.toLowerCase()
  const mode =
    modeWord === '' || modeWord === 'maj' || modeWord === 'major'
      ? 'major'
      : modeWord === 'm' || modeWord === 'min' || modeWord === 'minor'
        ? 'minor'
        : null
  if (mode === null) return null
  const parsed = KeyValueSchema.safeParse({
    tonic: simplestTonic(letter.toUpperCase() + accidental, mode),
    mode
  })
  return parsed.success ? parsed.data : null
}

/** `tempo` («120», 120, «120.5») → tempo de la ficha, o `null` si falta o está fuera de rango. */
export function parseGetSongBpmTempo(raw: string | number | null | undefined): TempoValue | null {
  if (raw === null || raw === undefined || raw === '') return null
  const bpm = typeof raw === 'number' ? raw : Number(raw.trim())
  if (!Number.isFinite(bpm)) return null
  const parsed = TempoValueSchema.safeParse({ bpm })
  return parsed.success ? parsed.data : null
}

/** `time_sig` («4/4», «6/8») → compás de la ficha, o `null`. */
export function parseGetSongBpmTimeSignature(
  raw: string | null | undefined
): TimeSignatureValue | null {
  const match = raw ? /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(raw) : null
  if (!match) return null
  const parsed = TimeSignatureValueSchema.safeParse({
    beats: Number(match[1]),
    beatType: Number(match[2])
  })
  return parsed.success ? parsed.data : null
}

/** El resultado que mejor encaja: título y artista iguales (normalizados), luego título, luego el primero. */
export function pickBestMatch(
  items: readonly SearchItem[],
  lookup: SongLookup
): SearchItem | undefined {
  const title = normalizeForSearch(lookup.title)
  const artist = normalizeForSearch(lookup.artist)
  const sameTitle = items.filter((item) => normalizeForSearch(item.title) === title)
  return (
    sameTitle.find((item) => normalizeForSearch(item.artist?.name ?? '') === artist) ??
    sameTitle[0] ??
    items[0]
  )
}

/** ¿El texto de error del cuerpo habla de la clave? (Lo normal es un HTTP 401.) */
const mentionsApiKey = (message: string): boolean => /api.?key|apikey|\bkey\b/i.test(message)

function bodyError(message: string): SourceError {
  return mentionsApiKey(message)
    ? new SourceError('INVALID_API_KEY', 'GetSongBPM', 'La fuente rechaza la clave')
    : new SourceError('INVALID_RESPONSE', 'GetSongBPM', 'La fuente ha devuelto un error')
}

function toFacts(song: Song): GetSongBpmFacts {
  return {
    songId: song.id,
    title: song.title,
    artist: song.artist?.name ?? null,
    key: parseGetSongBpmKey(song.key_of),
    tempo: parseGetSongBpmTempo(song.tempo),
    timeSignature: parseGetSongBpmTimeSignature(song.time_sig)
  }
}

// --- Cliente ------------------------------------------------------------------

export interface GetSongBpmClientDeps {
  fetch: FetchLike
  userAgent: string
  cache: ApiCache
  /**
   * Clave de la API (`secrets.getSecret('getSongBpmApiKey')`). Solo se llama si
   * hay que ir a la red. Si devuelve `undefined` o lanza, `NO_API_KEY`.
   */
  getApiKey: () => Promise<string | undefined>
  now?: () => Date
  limiter?: RateLimiter
}

export function createGetSongBpmClient(deps: GetSongBpmClientDeps): GetSongBpmClient {
  const now = deps.now ?? (() => new Date())
  const limiter = deps.limiter ?? createRateLimiter({ minIntervalMs: GETSONGBPM_MIN_INTERVAL_MS })
  const http = createHttpJsonClient({
    source: 'GetSongBPM',
    fetch: deps.fetch,
    userAgent: deps.userAgent,
    limiter,
    // Clave no válida o ausente: 401. El 403 se acepta por prudencia.
    authFailureStatuses: [401, 403]
  })

  async function requireApiKey(): Promise<string> {
    let apiKey: string | undefined
    try {
      apiKey = await deps.getApiKey()
    } catch {
      // Clave guardada que no se puede descifrar: hay que volver a introducirla.
      apiKey = undefined
    }
    if (!apiKey) throw new SourceError('NO_API_KEY', 'GetSongBPM', 'No hay clave de la API')
    return apiKey
  }

  /** Petición autenticada (la clave solo existe dentro de esta función). */
  async function getAuthenticated(path: string, params: Record<string, string>): Promise<unknown> {
    const apiKey = await requireApiKey()
    const url = new URL(path, GETSONGBPM_API_URL)
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
    return http.getJson(url, { 'X-API-KEY': apiKey })
  }

  return {
    async findSong(lookup) {
      const title = lookup.title.trim()
      const artist = lookup.artist.trim()

      const search = await readThrough({
        cache: deps.cache,
        provider: 'GetSongBPM',
        key: buildCacheKey('GetSongBPM', 'search', {
          title: normalizeCacheText(title),
          artist: normalizeCacheText(artist)
        }),
        schema: SearchResponseSchema,
        now,
        load: () =>
          getAuthenticated('search/', { type: 'both', lookup: `song:${title} artist:${artist}` }),
        reject: (data) => {
          if (data.error !== undefined) return bodyError(data.error)
          if (data.search === undefined) {
            return new SourceError('INVALID_RESPONSE', 'GetSongBPM', 'Respuesta sin «search»')
          }
          if (!Array.isArray(data.search) || data.search.length === 0) {
            return new SourceError('NOT_FOUND', 'GetSongBPM', 'Sin resultados')
          }
          return undefined
        }
      })
      const items = Array.isArray(search.data.search) ? search.data.search : []
      const match = pickBestMatch(items, { title, artist })
      if (!match) throw new SourceError('NOT_FOUND', 'GetSongBPM', 'Sin resultados')

      const { data, fetchedAt } = await readThrough({
        cache: deps.cache,
        provider: 'GetSongBPM',
        key: buildCacheKey('GetSongBPM', 'song', { id: match.id }),
        schema: SongResponseSchema,
        now,
        load: () => getAuthenticated('song/', { id: match.id }),
        reject: (body) => {
          if (body.error !== undefined) return bodyError(body.error)
          if (body.song === undefined) {
            return new SourceError('INVALID_RESPONSE', 'GetSongBPM', 'Respuesta sin «song»')
          }
          if ('error' in body.song)
            return new SourceError('NOT_FOUND', 'GetSongBPM', 'Canción no encontrada')
          return undefined
        }
      })
      const song = data.song
      if (song === undefined || 'error' in song) {
        throw new SourceError('NOT_FOUND', 'GetSongBPM', 'Canción no encontrada')
      }
      return {
        value: toFacts(song),
        provenance: {
          sourceName: 'GetSongBPM',
          sourceUrl:
            sanitizeSourceUrl(song.uri ?? '') ??
            sanitizeSourceUrl(match.uri ?? '') ??
            GETSONGBPM_WEB_URL,
          fetchedAt
        }
      }
    }
  }
}
