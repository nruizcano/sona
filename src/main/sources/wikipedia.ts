/**
 * Cliente de Wikipedia (ADR 0001 D5, ADR 0012 D10): resumen de la página de la
 * canción como contexto, **primero en el idioma de la interfaz** (`es` →
 * es.wikipedia.org, `en-GB` → en.wikipedia.org) y, si no hay página, en el otro.
 * Se guarda con la URL de la página y la licencia **CC BY-SA 4.0** para citarla.
 *
 * API verificada el 2026-12-07 con respuestas reales:
 * - Búsqueda (API REST de MediaWiki):
 *   `GET https://<edición>.wikipedia.org/w/rest.php/v1/search/page?q=…&limit=…`
 *   → `{ pages: [{ id, key, title, excerpt, description, … }] }`.
 *   https://www.mediawiki.org/wiki/API:REST_API/Reference#Search_pages
 * - Resumen (Wikimedia REST API):
 *   `GET https://<edición>.wikipedia.org/api/rest_v1/page/summary/<key>`
 *   → `{ type, title, description, extract, lang, content_urls: { desktop: { page } }, … }`;
 *   404 si no existe. `type: 'disambiguation'` en páginas de desambiguación.
 * - Política de Wikimedia: `User-Agent` con nombre de la app y contacto; 429 si
 *   se abusa. Sin límite fijo publicado para lecturas: se usa una cola de 200 ms.
 * - Aviso: Wikimedia está retirando RESTBase de forma progresiva. `page/summary`
 *   sigue respondiendo (comprobado el 2026-12-07); si desaparece, el resumen se
 *   puede pedir con el Action API (`prop=extracts`) sin cambiar la interfaz.
 *
 * Cómo se elige la página (heurística): entre los resultados de buscar
 * «título artista», los que tienen el mismo título que la canción (ignorando
 * mayúsculas, tildes y una aclaración final entre paréntesis) y cuya
 * descripción o aclaración indica que es una canción («canción», «sencillo»,
 * «song», «single») o nombra al artista. Si ninguno encaja, no hay página en
 * esa edición: se evita devolver la página del artista, del álbum o de una película.
 */
import * as z from 'zod'
import type { Locale } from '@shared/i18n/locales'
import { normalizeForSearch } from '@shared/domain/song'
import { buildCacheKey, normalizeCacheText, readThrough, type ApiCache } from './cache'
import { SourceError, toSourceError } from './errors'
import { createHttpJsonClient, type FetchLike } from './http'
import { WIKIPEDIA_LICENSE, sanitizeSourceUrl, type Sourced } from './provenance'
import { createRateLimiter, type RateLimiter } from './rateLimiter'

export const WIKIPEDIA_MIN_INTERVAL_MS = 200
const SEARCH_LIMIT = 5

/** Edición de Wikipedia de cada idioma de la interfaz. */
export const WIKIPEDIA_EDITIONS = { es: 'es', 'en-GB': 'en' } as const satisfies Record<
  Locale,
  string
>
type Edition = (typeof WIKIPEDIA_EDITIONS)[Locale]

/** Orden de consulta: primero el idioma de la interfaz y luego el otro. */
export function editionOrder(locale: Locale): Locale[] {
  return locale === 'es' ? ['es', 'en-GB'] : ['en-GB', 'es']
}

/** Contexto de Wikipedia (`song_field_values.field = 'context.about'`). */
export interface WikipediaContextValue {
  /** Resumen en texto plano (introducción de la página). */
  text: string
  /** Título de la página, para la cita. */
  articleTitle: string
  /** Descripción corta de Wikidata («canción de Queen de 1975»), o `null`. */
  description: string | null
  license: typeof WIKIPEDIA_LICENSE.name
  licenseUrl: typeof WIKIPEDIA_LICENSE.url
}

/** El contexto con su procedencia y el idioma en que está escrito (ADR 0012 D10). */
export interface WikipediaContext extends Sourced<WikipediaContextValue> {
  locale: Locale
}

export interface WikipediaLookup {
  title: string
  artist: string
  /** Idioma efectivo de la interfaz (lo lee `main` de su estado, nunca del renderer). */
  locale: Locale
}

export interface WikipediaClient {
  /**
   * Resumen de la página de la canción en el idioma de la interfaz o, si no
   * hay, en el otro.
   * @throws SourceError (`NOT_FOUND` si no hay página en ninguna de las dos).
   */
  getSongContext(lookup: WikipediaLookup): Promise<WikipediaContext>
}

// --- Esquemas -----------------------------------------------------------------

const SearchPageSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullish()
})
type SearchPage = z.infer<typeof SearchPageSchema>

export const WikipediaSearchResponseSchema = z.object({ pages: z.array(SearchPageSchema) })

export const WikipediaSummaryResponseSchema = z.object({
  type: z.string(),
  title: z.string().min(1),
  description: z.string().nullish(),
  extract: z.string(),
  content_urls: z.object({ desktop: z.object({ page: z.string() }) }).nullish()
})

// --- Elección de la página ----------------------------------------------------

const SONG_WORDS = /\b(cancion|sencillo|song|single)\b/

/** Título sin la aclaración final entre paréntesis: «Hello (Adele song)» → «Hello», «Adele song». */
function splitTitle(title: string): { base: string; qualifier: string } {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(title)
  return match
    ? { base: normalizeForSearch(match[1] ?? ''), qualifier: normalizeForSearch(match[2] ?? '') }
    : { base: normalizeForSearch(title), qualifier: '' }
}

/** Página de la canción entre los resultados de búsqueda, o `undefined` (ver la cabecera). */
export function pickSongPage(
  pages: readonly SearchPage[],
  lookup: Pick<WikipediaLookup, 'title' | 'artist'>
): SearchPage | undefined {
  const song = normalizeForSearch(lookup.title)
  const artist = normalizeForSearch(lookup.artist)
  let best: { page: SearchPage; score: number } | undefined
  for (const page of pages) {
    const { base, qualifier } = splitTitle(page.title)
    if (base !== song) continue
    const about = `${normalizeForSearch(page.description ?? '')} ${qualifier}`
    const songish = SONG_WORDS.test(about)
    const mentionsArtist = artist !== '' && about.includes(artist)
    if (!songish && !mentionsArtist) continue
    const score = (songish ? 2 : 0) + (mentionsArtist ? 2 : 0) + (qualifier === '' ? 1 : 0)
    if (!best || score > best.score) best = { page, score }
  }
  return best?.page
}

function editionUrl(edition: Edition): string {
  return `https://${edition}.wikipedia.org/`
}

/** URL de la página: la de la respuesta si es de esa Wikipedia; si no, se construye. */
function pageUrl(edition: Edition, key: string, reported: string | undefined): string {
  const sanitized = reported === undefined ? undefined : sanitizeSourceUrl(reported)
  if (sanitized && new URL(sanitized).hostname === `${edition}.wikipedia.org`) return sanitized
  return `${editionUrl(edition)}wiki/${encodeURIComponent(key)}`
}

// --- Cliente ------------------------------------------------------------------

export interface WikipediaClientDeps {
  fetch: FetchLike
  userAgent: string
  cache: ApiCache
  now?: () => Date
  limiter?: RateLimiter
}

export function createWikipediaClient(deps: WikipediaClientDeps): WikipediaClient {
  const now = deps.now ?? (() => new Date())
  const limiter = deps.limiter ?? createRateLimiter({ minIntervalMs: WIKIPEDIA_MIN_INTERVAL_MS })
  const http = createHttpJsonClient({
    source: 'Wikipedia',
    fetch: deps.fetch,
    userAgent: deps.userAgent
  })

  async function fromEdition(lookup: WikipediaLookup, locale: Locale): Promise<WikipediaContext> {
    const edition = WIKIPEDIA_EDITIONS[locale]
    const query = `${lookup.title.trim()} ${lookup.artist.trim()}`
    const search = await readThrough({
      cache: deps.cache,
      provider: 'Wikipedia',
      key: buildCacheKey('Wikipedia', 'search', { edition, q: normalizeCacheText(query) }),
      schema: WikipediaSearchResponseSchema,
      now,
      load: () => {
        const url = new URL('w/rest.php/v1/search/page', editionUrl(edition))
        url.searchParams.set('q', query)
        url.searchParams.set('limit', String(SEARCH_LIMIT))
        return limiter.schedule(() => http.getJson(url))
      }
    })
    const page = pickSongPage(search.data.pages, lookup)
    if (!page) throw new SourceError('NOT_FOUND', 'Wikipedia', `Sin página en ${edition}`)

    const { data, fetchedAt } = await readThrough({
      cache: deps.cache,
      provider: 'Wikipedia',
      // La clave de la página distingue mayúsculas: se guarda tal cual.
      key: buildCacheKey('Wikipedia', 'summary', { edition, page: page.key }),
      schema: WikipediaSummaryResponseSchema,
      now,
      reject: (summary) =>
        summary.type !== 'standard' || summary.extract.trim() === ''
          ? new SourceError('NOT_FOUND', 'Wikipedia', `Página sin resumen en ${edition}`)
          : undefined,
      load: () => {
        const url = new URL(
          `api/rest_v1/page/summary/${encodeURIComponent(page.key)}`,
          editionUrl(edition)
        )
        return limiter.schedule(() => http.getJson(url))
      }
    })
    return {
      value: {
        text: data.extract.trim(),
        articleTitle: data.title,
        description: data.description || null,
        license: WIKIPEDIA_LICENSE.name,
        licenseUrl: WIKIPEDIA_LICENSE.url
      },
      provenance: {
        sourceName: 'Wikipedia',
        sourceUrl: pageUrl(edition, page.key, data.content_urls?.desktop.page),
        fetchedAt
      },
      locale
    }
  }

  return {
    async getSongContext(lookup) {
      const errors: SourceError[] = []
      for (const locale of editionOrder(lookup.locale)) {
        try {
          return await fromEdition(lookup, locale)
        } catch (error) {
          errors.push(toSourceError(error, 'Wikipedia'))
        }
      }
      // Si alguna edición falló por algo distinto de «no encontrado», ese error
      // es más útil (p. ej. sin red); si no, no hay página en ninguna.
      throw (
        errors.find((error) => error.code !== 'NOT_FOUND') ??
        new SourceError('NOT_FOUND', 'Wikipedia', 'Sin página en ninguna edición')
      )
    }
  }
}
