/**
 * Dobles para los tests de las fuentes externas. Solo lo importan los tests:
 * **ningún test llama a la red** (respuestas grabadas en `__fixtures__/`).
 *
 * Origen de los fixtures (2026-12-07):
 * - MusicBrainz, Wikipedia (es) y LRCLIB: respuestas reales recortadas. En las
 *   de Wikipedia y LRCLIB se han sustituido los textos (resumen, extractos y
 *   letra) por textos de ejemplo, para no copiar contenido con derechos.
 * - Wikipedia (en): construida con la forma de una respuesta real de en.wikipedia.
 * - GetSongBPM: **construidas** a partir de la documentación (sin clave no se
 *   pueden grabar). Hay que sustituirlas por respuestas reales cuando haya clave.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FetchLike } from './http'
import { createRateLimiter, type RateLimiter } from './rateLimiter'

const FIXTURES_DIR = join(import.meta.dirname, '__fixtures__')

/** Lee un fixture JSON de `__fixtures__/`. */
export function fixture(name: string): unknown {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, name), 'utf8')) as unknown
}

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers }
  })
}

export interface RecordedRequest {
  url: URL
  headers: Headers
  /** Momento de la petición según el reloj del doble (virtual si se pasa `now`). */
  at: number
}

export type Route = (url: URL) => Response | Promise<Response> | undefined

/**
 * `fetch` falso: recorre las rutas en orden y usa la primera que responda. Si
 * ninguna responde, falla el test (así se detectan peticiones inesperadas).
 */
export function createFakeFetch(routes: Route[], now: () => number = Date.now) {
  const requests: RecordedRequest[] = []
  const fetch: FetchLike = async (input, init) => {
    const url = new URL(input)
    requests.push({ url, headers: new Headers(init.headers), at: now() })
    for (const route of routes) {
      const response = await route(url)
      if (response) return response
    }
    throw new Error(`Petición inesperada en el test: ${url.pathname}`)
  }
  return { fetch, requests }
}

/** Ruta que responde a las URL cuyo `pathname` empieza por `path` (y, opcional, cumplen `when`). */
export function route(
  path: string,
  respond: (url: URL) => Response,
  when: (url: URL) => boolean = () => true
): Route {
  return (url) => (url.pathname.startsWith(path) && when(url) ? respond(url) : undefined)
}

/** Reloj virtual: `sleep` avanza el tiempo al instante, sin esperar de verdad. */
export function createVirtualClock(start = Date.parse('2026-12-07T10:00:00.000Z')) {
  let current = start
  return {
    now: () => current,
    date: () => new Date(current),
    advance: (ms: number) => {
      current += ms
    },
    sleep: (ms: number) => {
      current += ms
      return Promise.resolve()
    }
  }
}

/** Cola sin espera (tests que no prueban el límite). */
export function immediateLimiter(): RateLimiter {
  return createRateLimiter({ minIntervalMs: 0 })
}

export const TEST_USER_AGENT = 'Sona/0.1.0 (https://github.com/nruizcano/sona)'
