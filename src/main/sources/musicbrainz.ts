/**
 * Cliente de MusicBrainz (ADR 0001 D5): búsqueda de grabaciones por título y
 * artista. El MBID de la grabación (`recording id`) es la clave de la canción
 * en la BD (`songs.mbid`).
 *
 * API verificada el 2026-12-07 (documentación oficial y una respuesta real):
 * - `GET https://musicbrainz.org/ws/2/recording?query=<Lucene>&fmt=json&limit=<1..100>`
 *   https://musicbrainz.org/doc/MusicBrainz_API/Search
 * - Respuesta: `{ created, count, offset, recordings: [{ id, score, title,
 *   length, disambiguation, 'artist-credit', 'first-release-date', releases }] }`.
 * - Límite: ~1 petición/s por IP; si se supera, **HTTP 503**. También responde 503
 *   cuando está saturado para todos (`X-RateLimit-Zone: global`, `Retry-After: 1`):
 *   el 2026-12-23 rechazaba la mayoría de las peticiones, así que se reintenta. `User-Agent`
 *   obligatorio con nombre, versión y contacto.
 *   https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting
 * - Datos principales con licencia CC0.
 *
 * Orden (SONA-51, comprobado con respuestas reales el 2026-12-23): casi todas las
 * grabaciones de una canción conocida empatan a 100 y llegan sin orden útil. La de
 * estudio de «Bohemian Rhapsody» era la 87.ª, detrás de directos no oficiales. Por
 * eso se pide el máximo (100), se ordena aquí y se devuelven las primeras.
 *
 * Todas las peticiones pasan por **una** cola con 1 s entre peticiones
 * (compartida por todas las operaciones del cliente). La caché va antes de la
 * cola: un acierto no consume turno.
 */
import * as z from 'zod'
import { buildCacheKey, normalizeCacheText, readThrough, type ApiCache } from './cache'
import { createHttpJsonClient, type FetchLike } from './http'
import type { Sourced } from './provenance'
import { createRateLimiter, type RateLimiter } from './rateLimiter'

export const MUSICBRAINZ_API_URL = 'https://musicbrainz.org/ws/2/'
export const MUSICBRAINZ_WEB_URL = 'https://musicbrainz.org/'
/** 1 petición por segundo (política de MusicBrainz). */
export const MUSICBRAINZ_MIN_INTERVAL_MS = 1000
/** Esperas antes de reintentar un 503: siete intentos en unos 15 s, cada vez más espaciados. */
export const MUSICBRAINZ_RETRY_DELAYS_MS = [1000, 1500, 2000, 2500, 3500, 4500] as const
export const MUSICBRAINZ_DEFAULT_LIMIT = 10
export const MUSICBRAINZ_MAX_LIMIT = 25
/** Grabaciones que se piden para ordenarlas: el máximo de la API. */
export const MUSICBRAINZ_FETCH_SIZE = 100

/** Una grabación encontrada, ya en el vocabulario de Sona. */
export interface MusicBrainzRecording {
  /** MBID de la grabación. */
  mbid: string
  title: string
  /** Artista tal como aparece acreditado («Queen», «Simon & Garfunkel»). */
  artist: string
  /** Álbum más representativo (oficial y de estudio si lo hay), o `null`. */
  album: string | null
  /** Año de la primera publicación, o `null`. */
  year: number | null
  durationMs: number | null
  /** Aclaración de MusicBrainz («live», «acoustic»…) para distinguir versiones. */
  disambiguation: string | null
  /** Relevancia de la búsqueda, 0–100. */
  score: number
}

export interface RecordingSearchQuery {
  title: string
  artist?: string | undefined
  /** 1–25; por defecto 10. */
  limit?: number | undefined
}

export interface MusicBrainzClient {
  /**
   * Grabaciones que encajan con el título (y el artista), la original primero. Una
   * búsqueda sin resultados devuelve `[]`.
   * @throws SourceError
   */
  searchRecordings(query: RecordingSearchQuery): Promise<Sourced<MusicBrainzRecording>[]>
}

// --- Esquema de la respuesta (solo lo que se usa) ------------------------------

/** MBID: UUID en minúsculas. */
const MbidSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)

const ReleaseSchema = z.object({
  id: MbidSchema,
  title: z.string(),
  status: z.string().nullish(),
  date: z.string().nullish(),
  'release-group': z
    .object({
      'primary-type': z.string().nullish(),
      'secondary-types': z.array(z.string()).nullish()
    })
    .nullish()
})
type Release = z.infer<typeof ReleaseSchema>

const RecordingSchema = z.object({
  id: MbidSchema,
  score: z.number().min(0).max(100),
  title: z.string().min(1),
  length: z.number().int().nonnegative().nullish(),
  disambiguation: z.string().nullish(),
  'artist-credit': z
    .array(z.object({ name: z.string(), joinphrase: z.string().nullish() }))
    .nullish(),
  'first-release-date': z.string().nullish(),
  releases: z.array(ReleaseSchema).nullish()
})
type Recording = z.infer<typeof RecordingSchema>

export const RecordingSearchResponseSchema = z.object({
  recordings: z.array(RecordingSchema)
})

// --- Conversión ---------------------------------------------------------------

/** Escapa un texto para ir entre comillas en una consulta Lucene. */
export function escapeLucenePhrase(text: string): string {
  return text.replace(/[\\"]/g, (char) => `\\${char}`)
}

/** Consulta Lucene de grabaciones: `recording:"…" AND artist:"…"`. */
export function buildRecordingQuery(title: string, artist?: string): string {
  const parts = [`recording:"${escapeLucenePhrase(title.trim())}"`]
  const trimmedArtist = artist?.trim()
  if (trimmedArtist) parts.push(`artist:"${escapeLucenePhrase(trimmedArtist)}"`)
  return parts.join(' AND ')
}

function creditedArtist(recording: Recording): string {
  const credits = recording['artist-credit'] ?? []
  return credits
    .map(
      (credit, index) => credit.name + (index < credits.length - 1 ? (credit.joinphrase ?? '') : '')
    )
    .join('')
    .trim()
}

/**
 * Prioridad de una publicación para elegir el álbum: oficial > sin tipos
 * secundarios (recopilatorio, directo…) > álbum. Así, un sencillo oficial va
 * antes que un recopilatorio.
 */
function releaseRank(release: Release): number {
  const group = release['release-group']
  let rank = 0
  if (release.status === 'Official') rank += 4
  if (group?.['primary-type'] === 'Album') rank += 1
  if ((group?.['secondary-types'] ?? []).length === 0) rank += 2
  return rank
}

/** Álbum más representativo: mejor rango y, a igualdad, el más antiguo (sin fecha, al final). */
function pickAlbum(releases: readonly Release[]): string | null {
  const sorted = [...releases].sort((a, b) => {
    const byRank = releaseRank(b) - releaseRank(a)
    if (byRank !== 0) return byRank
    const dateA = a.date || '9999'
    const dateB = b.date || '9999'
    return dateA < dateB ? -1 : dateA > dateB ? 1 : 0
  })
  return sorted[0]?.title ?? null
}

/** Aclaraciones de versiones que no son la de estudio («live, 1986-08-09: …», «take 1»). */
const ALTERNATE_VERSION =
  /\b(live|karaoke|instrumental|demo|remix|acoustic|rehearsal|session|cover|take)\b/i

/** Directo, karaoke, toma alternativa…: por su aclaración o porque solo sale en directos. */
function isAlternateVersion(recording: Recording): boolean {
  if (ALTERNATE_VERSION.test(recording.disambiguation ?? '')) return true
  const releases = recording.releases ?? []
  return (
    releases.length > 0 &&
    releases.every((release) => release['release-group']?.['secondary-types']?.includes('Live'))
  )
}

/** Título para comparar: sin mayúsculas, tildes ni signos. */
function comparableTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * Ordena las grabaciones para que la original salga arriba: título exacto,
 * relevancia de MusicBrainz, versión de estudio y número de publicaciones
 * oficiales (la original se ha reeditado mucho más). A igualdad, como llegaron.
 */
function sortRecordings(recordings: readonly Recording[], title: string): Recording[] {
  const wanted = comparableTitle(title)
  return recordings
    .map((recording) => ({
      recording,
      exact: Number(comparableTitle(recording.title) === wanted),
      studio: Number(!isAlternateVersion(recording)),
      official: (recording.releases ?? []).filter(({ status }) => status === 'Official').length
    }))
    .sort(
      (a, b) =>
        b.exact - a.exact ||
        b.recording.score - a.recording.score ||
        b.studio - a.studio ||
        b.official - a.official
    )
    .map(({ recording }) => recording)
}

function yearOf(date: string | null | undefined): number | null {
  const match = date ? /^(\d{4})/.exec(date) : null
  return match?.[1] ? Number(match[1]) : null
}

function toRecording(recording: Recording): MusicBrainzRecording {
  return {
    mbid: recording.id,
    title: recording.title,
    artist: creditedArtist(recording),
    album: pickAlbum(recording.releases ?? []),
    year: yearOf(recording['first-release-date']),
    durationMs: recording.length ?? null,
    disambiguation: recording.disambiguation || null,
    score: recording.score
  }
}

/** Página pública de una grabación (atribución). */
export function musicBrainzRecordingUrl(mbid: string): string {
  return `${MUSICBRAINZ_WEB_URL}recording/${mbid}`
}

// --- Cliente ------------------------------------------------------------------

export interface MusicBrainzClientDeps {
  fetch: FetchLike
  userAgent: string
  cache: ApiCache
  now?: () => Date
  /** Por defecto, una cola propia de 1 petición/s. */
  limiter?: RateLimiter
  /** Espera entre reintentos (tests). */
  sleep?: (ms: number) => Promise<void>
}

export function createMusicBrainzClient(deps: MusicBrainzClientDeps): MusicBrainzClient {
  const now = deps.now ?? (() => new Date())
  const limiter = deps.limiter ?? createRateLimiter({ minIntervalMs: MUSICBRAINZ_MIN_INTERVAL_MS })
  const http = createHttpJsonClient({
    source: 'MusicBrainz',
    fetch: deps.fetch,
    userAgent: deps.userAgent,
    limiter,
    // MusicBrainz responde 503 cuando se supera el límite por IP o está saturado.
    rateLimitStatuses: [429, 503],
    rateLimitRetryDelaysMs: MUSICBRAINZ_RETRY_DELAYS_MS,
    ...(deps.sleep && { sleep: deps.sleep })
  })

  return {
    async searchRecordings({ title, artist, limit = MUSICBRAINZ_DEFAULT_LIMIT }) {
      const size = Math.min(MUSICBRAINZ_MAX_LIMIT, Math.max(1, Math.trunc(limit)))
      const query = buildRecordingQuery(title, artist)
      const { data, fetchedAt } = await readThrough({
        cache: deps.cache,
        provider: 'MusicBrainz',
        key: buildCacheKey('MusicBrainz', 'recording-search', {
          title: normalizeCacheText(title),
          artist: artist?.trim() ? normalizeCacheText(artist) : undefined,
          limit: MUSICBRAINZ_FETCH_SIZE
        }),
        schema: RecordingSearchResponseSchema,
        now,
        load: () => {
          const url = new URL('recording', MUSICBRAINZ_API_URL)
          url.searchParams.set('query', query)
          url.searchParams.set('fmt', 'json')
          url.searchParams.set('limit', String(MUSICBRAINZ_FETCH_SIZE))
          return http.getJson(url)
        }
      })
      return sortRecordings(data.recordings, title)
        .slice(0, size)
        .map((recording) => ({
          value: toRecording(recording),
          provenance: {
            sourceName: 'MusicBrainz',
            sourceUrl: musicBrainzRecordingUrl(recording.id),
            fetchedAt
          }
        }))
    }
  }
}
