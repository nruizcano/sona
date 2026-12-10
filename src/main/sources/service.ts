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
 * Guardarlo en una canción es cosa de la ficha (`src/main/songs/sheetService.ts`,
 * SONA-35): este servicio no escribe en `songs` ni en `song_field_values`.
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

/** Lo que ha dado una fuente: sus valores o su fallo. */
export interface SourceFactsResult {
  source: ExternalSourceName
  values: SourcedFieldValue[]
  /** `null` si la fuente ha respondido (aunque no tenga todos los datos). */
  failure: SourceFailure | null
}

export interface FetchSongFactsOptions {
  /**
   * Se llama en cuanto responde (o falla) cada fuente, sin esperar a las demás
   * (carga progresiva de la ficha, H-030 CA2). Si lanza, `fetchSongFacts`
   * termina con ese error (p. ej. un fallo de la BD al guardar).
   */
  onSourceSettled?: (result: SourceFactsResult) => void
}

export interface SongSourcesService {
  /** @throws SourceError */
  searchRecordings(query: RecordingSearchQuery): Promise<Sourced<MusicBrainzRecording>[]>
  /**
   * Nunca lanza por una fuente: los fallos van en `failures`. Solo lanza si
   * lanza `onSourceSettled`.
   */
  fetchSongFacts(query: SongFactsQuery, options?: FetchSongFactsOptions): Promise<SongFactsResult>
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

    async fetchSongFacts({ title, artist, album, durationMs }, options = {}) {
      /** Espera a la fuente, convierte su respuesta o su fallo y avisa en cuanto lo tiene. */
      async function settle<T>(
        source: ExternalSourceName,
        request: () => Promise<T>,
        toValues: (response: T) => SourcedFieldValue[]
      ): Promise<SourceFactsResult> {
        let result: SourceFactsResult
        try {
          result = { source, values: toValues(await request()), failure: null }
        } catch (error) {
          result = { source, values: [], failure: failure(error, source) }
        }
        options.onSourceSettled?.(result)
        return result
      }

      // El orden del resultado es siempre el mismo (GetSongBPM, LRCLIB,
      // Wikipedia), aunque respondan en otro.
      const results = await Promise.all([
        settle(
          'GetSongBPM',
          () => deps.getSongBpm.findSong({ title, artist }),
          ({ value: facts, provenance }) => {
            const base = { provenance, locale: null, citations: null }
            const values: SourcedFieldValue[] = []
            if (facts.key) values.push({ field: 'key', value: facts.key, ...base })
            if (facts.tempo) values.push({ field: 'tempo', value: facts.tempo, ...base })
            if (facts.timeSignature) {
              values.push({ field: 'timeSignature', value: facts.timeSignature, ...base })
            }
            return values
          }
        ),
        settle(
          'LRCLIB',
          () => deps.lrclib.getLyrics({ title, artist, album, durationMs }),
          ({ value, provenance }) => [
            { field: 'lyrics', value, provenance, locale: null, citations: null }
          ]
        ),
        settle(
          'Wikipedia',
          () => deps.wikipedia.getSongContext({ title, artist, locale: deps.getLocale() }),
          ({ value, provenance, locale }) => [
            {
              field: 'context.about',
              value,
              provenance,
              locale,
              citations: [{ url: provenance.sourceUrl, title: value.articleTitle }]
            }
          ]
        )
      ])

      return {
        values: results.flatMap((result) => result.values),
        failures: results.flatMap((result) => (result.failure ? [result.failure] : []))
      }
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
 * por fuente) y el servicio. Lo monta `src/main/index.ts`: lo usan
 * `songs:searchRecordings` (SONA-28) y la ficha (`fetchSongFacts`, SONA-35).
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
