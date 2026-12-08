/**
 * Servicio que combina las fuentes externas de datos de canciones (SONA-34):
 *
 * - `searchRecordings`: búsqueda en MusicBrainz (identificar la canción y su MBID).
 * - `fetchSongFacts`: tonalidad, tempo y compás (GetSongBPM), letra (LRCLIB) y
 *   contexto (Wikipedia) **en paralelo**. Una fuente que falla no bloquea a las
 *   demás: el resultado trae los valores obtenidos y los fallos de cada fuente
 *   (solo fuente y código, sin mensajes ni datos de la petición).
 *
 * Cada valor lleva su procedencia (fuente, URL y fecha) y está listo para
 * guardarse en `song_field_values` con `toSongFieldValueInsert` (ADR 0002 D1).
 * Guardarlo en una canción es cosa del flujo de búsqueda y de la ficha (otros
 * tickets): este servicio no escribe en `songs` ni en `song_field_values`.
 */
import type { Locale } from '@shared/i18n/locales'
import type { KeyValue, TempoValue, TimeSignatureValue } from '@shared/domain/songFacts'
import type { SonaDatabase } from '../db/client'
import type { Citation, songFieldValues } from '../db/schema'
import type { SecretStore } from '../secrets/store'
import { createSqliteApiCache, type ApiCache } from './cache'
import { toSourceError, type SourceErrorCode } from './errors'
import { createGetSongBpmClient, type GetSongBpmClient } from './getSongBpm'
import { buildUserAgent, type FetchLike } from './http'
import { createLrclibClient, type LrclibClient, type LyricsValue } from './lrclib'
import {
  createMusicBrainzClient,
  type MusicBrainzClient,
  type MusicBrainzRecording,
  type RecordingSearchQuery
} from './musicbrainz'
import type { ExternalSourceName, SourceProvenance, Sourced } from './provenance'
import {
  createWikipediaClient,
  type WikipediaClient,
  type WikipediaContextValue
} from './wikipedia'

/** Valor de un campo de la ficha según su `field` (ADR 0002 `song_field_values.field`). */
export type SourceFieldValue =
  | { field: 'key'; value: KeyValue }
  | { field: 'tempo'; value: TempoValue }
  | { field: 'timeSignature'; value: TimeSignatureValue }
  | { field: 'lyrics'; value: LyricsValue }
  | { field: 'context.about'; value: WikipediaContextValue }

/** Un valor de la ficha obtenido de una fuente, con todo lo que pide `song_field_values`. */
export type SourcedFieldValue = SourceFieldValue & {
  provenance: SourceProvenance
  /** Idioma de los textos libres (contexto de Wikipedia); `null` en el resto (ADR 0012 D9-D10). */
  locale: Locale | null
  /** Cita para los textos con fuente (Wikipedia: página y título), o `null`. */
  citations: Citation[] | null
}

/** Una fuente que no ha podido dar sus datos. */
export interface SourceFailure {
  source: ExternalSourceName
  code: SourceErrorCode
  /** Espera pedida por la fuente antes de reintentar (solo `RATE_LIMITED`). */
  retryAfterMs?: number
}

export interface SongFactsQuery {
  title: string
  artist: string
  album?: string | null | undefined
  /** Duración de la grabación (de MusicBrainz): mejora la búsqueda de la letra. */
  durationMs?: number | null | undefined
}

export interface SongFactsResult {
  values: SourcedFieldValue[]
  failures: SourceFailure[]
}

export interface SongSourcesService {
  /** @throws SourceError */
  searchRecordings(query: RecordingSearchQuery): Promise<Sourced<MusicBrainzRecording>[]>
  /** Nunca lanza por una fuente: los fallos van en `failures`. */
  fetchSongFacts(query: SongFactsQuery): Promise<SongFactsResult>
}

export interface SongSourcesServiceDeps {
  musicBrainz: MusicBrainzClient
  getSongBpm: GetSongBpmClient
  lrclib: LrclibClient
  wikipedia: WikipediaClient
  /** Idioma efectivo de la interfaz (`i18n.service.getEffectiveLocale`). */
  getLocale: () => Locale
}

function failure(error: unknown, source: ExternalSourceName): SourceFailure {
  const { code, retryAfterMs } = toSourceError(error, source)
  return retryAfterMs === undefined ? { source, code } : { source, code, retryAfterMs }
}

export function createSongSourcesService(deps: SongSourcesServiceDeps): SongSourcesService {
  return {
    searchRecordings: (query) => deps.musicBrainz.searchRecordings(query),

    async fetchSongFacts({ title, artist, album, durationMs }) {
      const values: SourcedFieldValue[] = []
      const failures: SourceFailure[] = []

      const [bpm, lyrics, context] = await Promise.allSettled([
        deps.getSongBpm.findSong({ title, artist }),
        deps.lrclib.getLyrics({ title, artist, album, durationMs }),
        deps.wikipedia.getSongContext({ title, artist, locale: deps.getLocale() })
      ])

      if (bpm.status === 'fulfilled') {
        const { value: facts, provenance } = bpm.value
        const base = { provenance, locale: null, citations: null }
        if (facts.key) values.push({ field: 'key', value: facts.key, ...base })
        if (facts.tempo) values.push({ field: 'tempo', value: facts.tempo, ...base })
        if (facts.timeSignature) {
          values.push({ field: 'timeSignature', value: facts.timeSignature, ...base })
        }
      } else {
        failures.push(failure(bpm.reason, 'GetSongBPM'))
      }

      if (lyrics.status === 'fulfilled') {
        values.push({
          field: 'lyrics',
          value: lyrics.value.value,
          provenance: lyrics.value.provenance,
          locale: null,
          citations: null
        })
      } else {
        failures.push(failure(lyrics.reason, 'LRCLIB'))
      }

      if (context.status === 'fulfilled') {
        const { value, provenance, locale } = context.value
        values.push({
          field: 'context.about',
          value,
          provenance,
          locale,
          citations: [{ url: provenance.sourceUrl, title: value.articleTitle }]
        })
      } else {
        failures.push(failure(context.reason, 'Wikipedia'))
      }

      return { values, failures }
    }
  }
}

/** Fila de `song_field_values` lista para insertar (sin elegir: lo decide la ficha). */
export function toSongFieldValueInsert(
  songId: string,
  sourced: SourcedFieldValue
): typeof songFieldValues.$inferInsert {
  return {
    songId,
    field: sourced.field,
    value: sourced.value,
    provenanceKind: 'source',
    sourceName: sourced.provenance.sourceName,
    sourceUrl: sourced.provenance.sourceUrl,
    fetchedAt: sourced.provenance.fetchedAt,
    citations: sourced.citations,
    locale: sourced.locale,
    confidence: null,
    isSelected: false
  }
}

// --- Montaje para la app ------------------------------------------------------

export interface SongSourcesDeps {
  db: SonaDatabase
  /** `app.getVersion()`, para el `User-Agent`. */
  appVersion: string
  secrets: Pick<SecretStore, 'getSecret'>
  getLocale: () => Locale
  /** Por defecto, el `fetch` global de Node. */
  fetch?: FetchLike
  /** Por defecto, la caché en `api_cache`. */
  cache?: ApiCache
  now?: () => Date
}

/**
 * Crea los cuatro clientes (con una caché y un `User-Agent` comunes, y una cola
 * por fuente) y el servicio. Lo monta `src/main/index.ts`: hoy lo usa
 * `songs:searchRecordings` (SONA-28); `fetchSongFacts` llegará con la ficha (SONA-35).
 */
export function createSongSources(deps: SongSourcesDeps): SongSourcesService {
  const now = deps.now ?? (() => new Date())
  const fetch: FetchLike = deps.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const cache = deps.cache ?? createSqliteApiCache(deps.db, { now })
  const common = { fetch, userAgent: buildUserAgent(deps.appVersion), cache, now }
  return createSongSourcesService({
    musicBrainz: createMusicBrainzClient(common),
    getSongBpm: createGetSongBpmClient({
      ...common,
      getApiKey: () => deps.secrets.getSecret('getSongBpmApiKey')
    }),
    lrclib: createLrclibClient(common),
    wikipedia: createWikipediaClient(common),
    getLocale: deps.getLocale
  })
}
