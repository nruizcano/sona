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
}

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

export function createHttpJsonClient(options: HttpClientOptions): HttpJsonClient {
  const {
    source,
    fetch,
    userAgent,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    rateLimitStatuses = [429],
    authFailureStatuses = [],
    now = Date.now
  } = options

  return {
    async getJson(url, headers = {}) {
      let response: Response
      try {
        response = await fetch(url.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json', ...headers, 'User-Agent': userAgent },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs)
        })
      } catch {
        // Sin `cause`: el error de red podría incluir la URL.
        throw new SourceError('NETWORK_ERROR', source, 'La petición no ha llegado a la fuente')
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
        throw new SourceError(
          'SERVICE_UNAVAILABLE',
          source,
          `Fuente no disponible (HTTP ${status})`
        )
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
  }
}
