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
 * - Límite: ~1 petición/s por IP; si se supera, **HTTP 503**. `User-Agent`
 *   obligatorio con nombre, versión y contacto.
 *   https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting
 * - Datos principales con licencia CC0.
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
export const MUSICBRAINZ_DEFAULT_LIMIT = 10
export const MUSICBRAINZ_MAX_LIMIT = 25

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
   * Grabaciones que encajan con el título (y el artista), por relevancia. Una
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

/** Prioridad de una publicación para elegir el álbum: oficial > álbum > sin tipos secundarios (recopilatorio, directo…). */
function releaseRank(release: Release): number {
  const group = release['release-group']
  let rank = 0
  if (release.status === 'Official') rank += 4
  if (group?.['primary-type'] === 'Album') rank += 2
  if ((group?.['secondary-types'] ?? []).length === 0) rank += 1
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
}

export function createMusicBrainzClient(deps: MusicBrainzClientDeps): MusicBrainzClient {
  const now = deps.now ?? (() => new Date())
  const limiter = deps.limiter ?? createRateLimiter({ minIntervalMs: MUSICBRAINZ_MIN_INTERVAL_MS })
  const http = createHttpJsonClient({
    source: 'MusicBrainz',
    fetch: deps.fetch,
    userAgent: deps.userAgent,
    // MusicBrainz responde 503 cuando se supera el límite por IP.
    rateLimitStatuses: [429, 503]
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
          limit: size
        }),
        schema: RecordingSearchResponseSchema,
        now,
        load: () => {
          const url = new URL('recording', MUSICBRAINZ_API_URL)
          url.searchParams.set('query', query)
          url.searchParams.set('fmt', 'json')
          url.searchParams.set('limit', String(size))
          return limiter.schedule(() => http.getJson(url))
        }
      })
      return data.recordings.map((recording) => ({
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
