/**
 * Caché de respuestas de las fuentes externas con caducidad (ADR 0001 D7,
 * ADR 0006 D6: 30 días para MusicBrainz, GetSongBPM, LRCLIB y Wikipedia), en la
 * tabla `api_cache`.
 *
 * Qué se guarda: la respuesta **ya validada** por el esquema de zod del cliente
 * (los esquemas descartan los campos que Sona no usa). La **clave de caché**
 * describe la consulta (fuente, operación y parámetros) y **nunca** incluye la
 * clave de una API: los clientes la construyen con `buildCacheKey` sin ella.
 *
 * Solo se guardan respuestas correctas. Los errores (no encontrado, red…) no se
 * guardan: se vuelve a preguntar la próxima vez.
 */
import { and, eq, gt, lte } from 'drizzle-orm'
import type * as z from 'zod'
import type { SonaDatabase } from '../db/client'
import { apiCache } from '../db/schema'
import { SourceError } from './errors'
import type { ExternalSourceName } from './provenance'

/**
 * Proveedor de una entrada de la caché: las fuentes de datos de canciones y el
 * tipo de cambio del BCE (ADR 0006 D8, `src/main/ai/fx.ts`).
 */
export type CacheProvider = ExternalSourceName | 'ECB'

/** Caducidad de las fuentes externas (ADR 0006 D6). */
export const SOURCE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000

export interface CacheEntry {
  response: unknown
  /** Cuándo se obtuvo de la fuente (ISO 8601 UTC): es la fecha de la procedencia. */
  fetchedAt: string
}

export interface ApiCache {
  /** Entrada vigente, o `undefined` si no hay o ha caducado. */
  get(key: string): CacheEntry | undefined
  /** Guarda (o sustituye) la respuesta; caduca `ttlMs` después de `fetchedAt`. */
  set(key: string, provider: CacheProvider, response: unknown, fetchedAt: Date, ttlMs: number): void
  /** Borra las entradas caducadas y devuelve cuántas. */
  purgeExpired(): number
}

/** Texto de consulta normalizado para la clave: recortado, en minúsculas y con espacios simples. */
export function normalizeCacheText(text: string): string {
  return text.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Clave estable de una consulta: `fuente:operación:{parámetros ordenados}`.
 * Los parámetros `undefined` se omiten. Los textos libres (título, artista) los
 * normaliza quien llama con `normalizeCacheText`; los identificadores se pasan
 * tal cual (pueden distinguir mayúsculas). No se le pasa nunca la clave de una API.
 */
export function buildCacheKey(
  provider: CacheProvider,
  operation: string,
  params: Readonly<Record<string, string | number | undefined>>
): string {
  const entries = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return `${provider}:${operation}:${JSON.stringify(Object.fromEntries(entries))}`
}

export interface SqliteApiCacheOptions {
  /** Reloj (los tests fijan la fecha). */
  now?: () => Date
}

export function createSqliteApiCache(
  db: SonaDatabase,
  { now = () => new Date() }: SqliteApiCacheOptions = {}
): ApiCache {
  return {
    get(key) {
      const row = db
        .select({ response: apiCache.response, fetchedAt: apiCache.fetchedAt })
        .from(apiCache)
        .where(and(eq(apiCache.key, key), gt(apiCache.expiresAt, now().toISOString())))
        .get()
      return row ? { response: row.response, fetchedAt: row.fetchedAt } : undefined
    },
    set(key, provider, response, fetchedAt, ttlMs) {
      const values = {
        key,
        provider,
        response,
        fetchedAt: fetchedAt.toISOString(),
        expiresAt: new Date(fetchedAt.getTime() + ttlMs).toISOString()
      }
      db.insert(apiCache)
        .values(values)
        .onConflictDoUpdate({
          target: apiCache.key,
          set: {
            provider: values.provider,
            response: values.response,
            fetchedAt: values.fetchedAt,
            expiresAt: values.expiresAt
          }
        })
        .run()
    },
    purgeExpired() {
      return db.delete(apiCache).where(lte(apiCache.expiresAt, now().toISOString())).run().changes
    }
  }
}

export interface ReadThroughOptions<T> {
  cache: ApiCache
  provider: ExternalSourceName
  key: string
  /** Esquema de zod de la respuesta correcta. Lo que no lo cumple es `INVALID_RESPONSE`. */
  schema: z.ZodType<T>
  /** Petición a la fuente (solo si no hay entrada vigente en la caché). */
  load: () => Promise<unknown>
  /**
   * Comprueba una respuesta válida antes de guardarla; si devuelve un error, se
   * lanza y **no** se guarda (p. ej. «sin resultados» con HTTP 200).
   */
  reject?: (data: T) => SourceError | undefined
  now: () => Date
  ttlMs?: number
}

/**
 * Lee de la caché o, si no hay entrada vigente (o ya no cumple el esquema),
 * pide a la fuente, valida con zod y guarda. Devuelve el dato validado y la
 * fecha en que se obtuvo de la fuente.
 * @throws SourceError
 */
export async function readThrough<T>({
  cache,
  provider,
  key,
  schema,
  load,
  reject,
  now,
  ttlMs = SOURCE_CACHE_TTL_MS
}: ReadThroughOptions<T>): Promise<{ data: T; fetchedAt: string }> {
  const hit = cache.get(key)
  if (hit) {
    const cached = schema.safeParse(hit.response)
    if (cached.success) return { data: cached.data, fetchedAt: hit.fetchedAt }
    // Entrada de una versión anterior del esquema: se ignora y se sustituye.
  }
  const raw = await load()
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    // Sin los `issues`: podrían incluir textos de la respuesta.
    throw new SourceError(
      'INVALID_RESPONSE',
      provider,
      'La respuesta no cumple el esquema esperado'
    )
  }
  const error = reject?.(parsed.data)
  if (error) throw error
  const fetchedAt = now()
  cache.set(key, provider, parsed.data, fetchedAt, ttlMs)
  return { data: parsed.data, fetchedAt: fetchedAt.toISOString() }
}

/** Caché en memoria con la misma semántica (tests de los clientes). */
export function createMemoryApiCache({
  now = () => new Date()
}: SqliteApiCacheOptions = {}): ApiCache & {
  readonly entries: ReadonlyMap<string, CacheEntry & { provider: string; expiresAt: string }>
} {
  const entries = new Map<string, CacheEntry & { provider: string; expiresAt: string }>()
  return {
    entries,
    get(key) {
      const entry = entries.get(key)
      if (!entry || entry.expiresAt <= now().toISOString()) return undefined
      return { response: entry.response, fetchedAt: entry.fetchedAt }
    },
    set(key, provider, response, fetchedAt, ttlMs) {
      entries.set(key, {
        provider,
        response: structuredClone(response),
        fetchedAt: fetchedAt.toISOString(),
        expiresAt: new Date(fetchedAt.getTime() + ttlMs).toISOString()
      })
    },
    purgeExpired() {
      let removed = 0
      for (const [key, entry] of entries) {
        if (entry.expiresAt <= now().toISOString()) {
          entries.delete(key)
          removed += 1
        }
      }
      return removed
    }
  }
}
