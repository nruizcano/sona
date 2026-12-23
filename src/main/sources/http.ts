/**
 * Cliente HTTP mínimo de las fuentes externas: peticiones `GET` de JSON con el
 * `User-Agent` de Sona, tiempo máximo de espera y traducción de los fallos a
 * `SourceError`.
 *
 * El `fetch` se inyecta: en la app, el `fetch` global de Node (o `net.fetch` de
 * Electron si algún día hace falta el proxy del sistema); en los tests, un doble
 * con respuestas grabadas. **Nunca** hay llamadas reales a la red en los tests.
 *
 * Las claves de API van en cabeceras (`headers`), no en la URL, para que no
 * aparezcan en URLs que se registren o se guarden. Los mensajes de error no
 * incluyen la URL ni las cabeceras.
 */
import { SourceError } from './errors'
import type { ExternalSourceName } from './provenance'
import { defaultSleep, type RateLimiter } from './rateLimiter'

/** Lo que se usa de `fetch` (compatible con el `fetch` global y con `net.fetch`). */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>

/** Contacto público del proyecto (sin correo ni datos personales, decisión de la autora). */
export const SONA_CONTACT_URL = 'https://github.com/nruizcano/sona'

/**
 * `User-Agent` de Sona para todas las fuentes, con nombre, versión y contacto,
 * como piden MusicBrainz, Wikimedia y LRCLIB:
 * `Sona/0.1.0 (https://github.com/nruizcano/sona)`.
 */
export function buildUserAgent(appVersion: string): string {
  return `Sona/${appVersion} (${SONA_CONTACT_URL})`
}

/** Tiempo máximo de una petición. */
export const DEFAULT_TIMEOUT_MS = 15_000

export interface HttpClientOptions {
  source: ExternalSourceName
  fetch: FetchLike
  userAgent: string
  timeoutMs?: number
  /** Estados HTTP que significan «límite de peticiones». Por defecto, solo 429. */
  rateLimitStatuses?: readonly number[]
  /** Estados HTTP que significan «clave no válida» (solo fuentes con clave). */
  authFailureStatuses?: readonly number[]
  /** Reloj en ms (para `Retry-After` con fecha). */
  now?: () => number
  /**
   * Cola de la fuente (p. ej. 1 petición/s en MusicBrainz). **Cada intento**,
   * también el reintento, pasa por ella y consume su turno.
   */
  limiter?: RateLimiter
  /**
   * Esperas (ms) antes de cada reintento de un `RATE_LIMITED`; por defecto, ninguna
   * (no se reintenta). Se respeta `Retry-After` si es mayor, y si pide más de
   * `MAX_RETRY_AFTER_MS` se deja de insistir.
   */
  rateLimitRetryDelaysMs?: readonly number[]
  /** Espera (los tests avanzan un reloj virtual). */
  sleep?: (ms: number) => Promise<void>
}

/** `Retry-After` más largo que se espera sin preguntar. */
export const MAX_RETRY_AFTER_MS = 5_000

export interface HttpJsonClient {
  /**
   * `GET` y JSON de la respuesta (sin validar: lo valida cada cliente con zod).
   * @throws SourceError
   */
  getJson(url: URL, headers?: Readonly<Record<string, string>>): Promise<unknown>
}

/** `Retry-After` en ms (segundos o fecha HTTP), o `undefined` si no hay o no se entiende. */
export function parseRetryAfter(value: string | null, nowMs: number): number | undefined {
  if (value === null) return undefined
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000
  const date = Date.parse(trimmed)
  if (Number.isNaN(date)) return undefined
  return Math.max(0, date - nowMs)
}

/**
 * Fallo de conexión de `fetch` (no ha llegado respuesta HTTP y no es el tiempo
 * máximo de espera). Interno: `getJson` lo reintenta una vez y, si persiste, lo
 * convierte en `NETWORK_ERROR`.
 */
class ConnectionFailure extends Error {}

export function createHttpJsonClient(options: HttpClientOptions): HttpJsonClient {
  const {
    source,
    fetch,
    userAgent,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    rateLimitStatuses = [429],
    authFailureStatuses = [],
    now = Date.now,
    limiter,
    rateLimitRetryDelaysMs = [],
    sleep = defaultSleep
  } = options

  const networkError = (): SourceError =>
    // Sin `cause`: el error de red podría incluir la URL.
    new SourceError('NETWORK_ERROR', source, 'La petición no ha llegado a la fuente')

  /** Un intento completo: petición, estado HTTP y cuerpo JSON. */
  async function attempt(url: URL, headers: Readonly<Record<string, string>>): Promise<unknown> {
    const signal = AbortSignal.timeout(timeoutMs)
    let response: Response
    try {
      response = await fetch(url.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json', ...headers, 'User-Agent': userAgent },
        redirect: 'follow',
        signal
      })
    } catch {
      // Tiempo máximo agotado: no se reintenta (la fuente ya ha tenido su oportunidad).
      if (signal.aborted) throw networkError()
      throw new ConnectionFailure()
    }

    const { status } = response
    if (rateLimitStatuses.includes(status)) {
      const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'), now())
      throw new SourceError(
        'RATE_LIMITED',
        source,
        `Límite de peticiones (HTTP ${status})`,
        retryAfterMs === undefined ? {} : { retryAfterMs }
      )
    }
    if (authFailureStatuses.includes(status)) {
      throw new SourceError('INVALID_API_KEY', source, `Clave rechazada (HTTP ${status})`)
    }
    if (status === 404) {
      throw new SourceError('NOT_FOUND', source, 'No encontrado (HTTP 404)')
    }
    if (status >= 500 || status === 403) {
      throw new SourceError('SERVICE_UNAVAILABLE', source, `Fuente no disponible (HTTP ${status})`)
    }
    if (status < 200 || status >= 300) {
      throw new SourceError('INVALID_RESPONSE', source, `Respuesta inesperada (HTTP ${status})`)
    }

    let text: string
    try {
      text = await response.text()
    } catch {
      throw new SourceError('NETWORK_ERROR', source, 'La respuesta se ha cortado')
    }
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new SourceError('INVALID_RESPONSE', source, 'La respuesta no es JSON')
    }
  }

  const run = (url: URL, headers: Readonly<Record<string, string>>): Promise<unknown> =>
    limiter ? limiter.schedule(() => attempt(url, headers)) : attempt(url, headers)

  /** La petición, con un reintento si falla la conexión. */
  async function getOnce(url: URL, headers: Readonly<Record<string, string>>): Promise<unknown> {
    try {
      return await run(url, headers)
    } catch (error) {
      if (!(error instanceof ConnectionFailure)) throw error
    }
    // Un único reintento tras un fallo de conexión: tras un corte de red, el
    // `fetch` de Node (undici) puede reutilizar una conexión keep-alive que ya
    // está muerta; el reintento abre una nueva. Es un `GET` (idempotente) y
    // vuelve a pasar por la cola, así que respeta el límite de la fuente.
    try {
      return await run(url, headers)
    } catch (error) {
      if (error instanceof ConnectionFailure) throw networkError()
      throw error
    }
  }

  return {
    async getJson(url, headers = {}) {
      for (const delayMs of rateLimitRetryDelaysMs) {
        try {
          return await getOnce(url, headers)
        } catch (error) {
          if (!(error instanceof SourceError) || error.code !== 'RATE_LIMITED') throw error
          const retryAfterMs = error.retryAfterMs ?? 0
          if (retryAfterMs > MAX_RETRY_AFTER_MS) throw error
          await sleep(Math.max(delayMs, retryAfterMs))
        }
      }
      return getOnce(url, headers)
    }
  }
}
