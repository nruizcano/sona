/**
 * Cliente de LRCLIB (ADR 0001 D5): letra de una canción, sin clave.
 *
 * **Solo para uso personal**: los derechos de las letras son de sus titulares.
 * Sona la muestra a la autora y no la redistribuye (no se exporta ni se
 * comparte). Si no hay resultado, la autora la pega a mano.
 *
 * API verificada el 2026-12-07 en https://lrclib.net/docs.md y con una
 * respuesta real:
 * - `GET https://lrclib.net/api/get?track_name=…&artist_name=…[&album_name=…][&duration=<s>]`
 *   (la duración, en segundos, admite ±2 s de diferencia).
 * - Respuesta: `{ id, trackName, artistName, albumName, duration, instrumental,
 *   plainLyrics, syncedLyrics, … }`; `plainLyrics`/`syncedLyrics` son `null` en
 *   instrumentales. 404: `{ message, name: 'TrackNotFound', statusCode: 404 }`.
 * - Límites aproximados por IP: ~90 peticiones/min con un `User-Agent` que
 *   identifique la app; 429 con `Retry-After` si se supera. Recomiendan
 *   peticiones secuenciales con 200–500 ms entre ellas: cola de 300 ms.
 */
import * as z from 'zod'
import { buildCacheKey, normalizeCacheText, readThrough, type ApiCache } from './cache'
import { SourceError } from './errors'
import { createHttpJsonClient, type FetchLike } from './http'
import type { Sourced } from './provenance'
import { createRateLimiter, type RateLimiter } from './rateLimiter'

export const LRCLIB_API_URL = 'https://lrclib.net/api/'
export const LRCLIB_MIN_INTERVAL_MS = 300

/** Letra de una canción. Al menos uno de los dos textos, salvo en instrumentales. */
export interface LyricsValue {
  /** Letra sin marcas de tiempo, o `null`. */
  plain: string | null
  /** Letra sincronizada en formato LRC (`[mm:ss.xx] línea`), o `null`. */
  synced: string | null
  /** La canción es instrumental (no tiene letra). */
  instrumental: boolean
}

export interface LyricsLookup {
  title: string
  artist: string
  album?: string | null | undefined
  /** Duración de la grabación (p. ej. de MusicBrainz): mejora la coincidencia. */
  durationMs?: number | null | undefined
}

export interface LrclibClient {
  /**
   * Letra de la canción.
   * @throws SourceError (`NOT_FOUND` si LRCLIB no la tiene).
   */
  getLyrics(lookup: LyricsLookup): Promise<Sourced<LyricsValue>>
}

export const LyricsResponseSchema = z.object({
  id: z.number().int().nonnegative(),
  trackName: z.string(),
  artistName: z.string(),
  instrumental: z.boolean(),
  plainLyrics: z.string().nullish(),
  syncedLyrics: z.string().nullish()
})

/** Recurso de la letra en LRCLIB (atribución). LRCLIB no tiene página web por letra. */
export function lrclibRecordUrl(id: number): string {
  return `${LRCLIB_API_URL}get/${id}`
}

/** Duración en segundos para LRCLIB (1–3600), o `undefined`. */
function durationSeconds(durationMs: number | null | undefined): number | undefined {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs))
    return undefined
  const seconds = Math.round(durationMs / 1000)
  return seconds >= 1 && seconds <= 3600 ? seconds : undefined
}

export interface LrclibClientDeps {
  fetch: FetchLike
  userAgent: string
  cache: ApiCache
  now?: () => Date
  limiter?: RateLimiter
}

export function createLrclibClient(deps: LrclibClientDeps): LrclibClient {
  const now = deps.now ?? (() => new Date())
  const limiter = deps.limiter ?? createRateLimiter({ minIntervalMs: LRCLIB_MIN_INTERVAL_MS })
  const http = createHttpJsonClient({
    source: 'LRCLIB',
    fetch: deps.fetch,
    userAgent: deps.userAgent
  })

  return {
    async getLyrics({ title, artist, album, durationMs }) {
      const params = {
        track_name: title.trim(),
        artist_name: artist.trim(),
        album_name: album?.trim() || undefined,
        duration: durationSeconds(durationMs)
      }
      const { data, fetchedAt } = await readThrough({
        cache: deps.cache,
        provider: 'LRCLIB',
        key: buildCacheKey('LRCLIB', 'get', {
          ...params,
          track_name: normalizeCacheText(params.track_name),
          artist_name: normalizeCacheText(params.artist_name),
          album_name:
            params.album_name === undefined ? undefined : normalizeCacheText(params.album_name)
        }),
        schema: LyricsResponseSchema,
        now,
        reject: (record) =>
          !record.instrumental && !record.plainLyrics && !record.syncedLyrics
            ? new SourceError('NOT_FOUND', 'LRCLIB', 'Registro sin letra')
            : undefined,
        load: () => {
          const url = new URL('get', LRCLIB_API_URL)
          for (const [name, value] of Object.entries(params)) {
            if (value !== undefined) url.searchParams.set(name, String(value))
          }
          return limiter.schedule(() => http.getJson(url))
        }
      })
      return {
        value: {
          plain: data.plainLyrics || null,
          synced: data.syncedLyrics || null,
          instrumental: data.instrumental
        },
        provenance: { sourceName: 'LRCLIB', sourceUrl: lrclibRecordUrl(data.id), fetchedAt }
      }
    }
  }
}
