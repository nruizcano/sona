import { describe, expect, it } from 'vitest'
import { isSourceError, type SourceError } from './errors'
import { buildUserAgent, createHttpJsonClient, parseRetryAfter, type FetchLike } from './http'
import { createRateLimiter } from './rateLimiter'
import { createFakeFetch, createVirtualClock, jsonResponse, type Route } from './testing'

const URL_WITH_DATA = new URL('https://example.org/api/search?q=Mi+canci%C3%B3n+secreta')

function client(
  routes: Route[],
  options: { authFailureStatuses?: number[]; rateLimitStatuses?: number[] } = {}
) {
  const fake = createFakeFetch(routes)
  const http = createHttpJsonClient({
    source: 'LRCLIB',
    fetch: fake.fetch,
    userAgent: buildUserAgent('1.2.3'),
    now: () => Date.parse('2026-12-07T10:00:00Z'),
    ...options
  })
  return { http, ...fake }
}

async function failure(promise: Promise<unknown>): Promise<SourceError> {
  try {
    await promise
  } catch (error) {
    if (isSourceError(error)) return error
    throw error
  }
  throw new Error('Se esperaba un error')
}

describe('buildUserAgent', () => {
  it('lleva nombre, versión y la URL del repo como contacto, sin correo', () => {
    const userAgent = buildUserAgent('0.1.0')
    expect(userAgent).toBe('Sona/0.1.0 (https://github.com/nruizcano/sona)')
    expect(userAgent).not.toContain('@')
  })
})

describe('createHttpJsonClient', () => {
  it('envía el User-Agent de Sona y pide JSON', async () => {
    const { http, requests } = client([() => jsonResponse({ ok: true })])
    await expect(http.getJson(URL_WITH_DATA)).resolves.toEqual({ ok: true })
    expect(requests).toHaveLength(1)
    expect(requests[0]?.headers.get('user-agent')).toBe(
      'Sona/1.2.3 (https://github.com/nruizcano/sona)'
    )
    expect(requests[0]?.headers.get('accept')).toBe('application/json')
  })

  it('no deja que una cabecera de quien llama sustituya el User-Agent', async () => {
    const { http, requests } = client([() => jsonResponse({})])
    await http.getJson(URL_WITH_DATA, { 'User-Agent': 'otro' })
    expect(requests[0]?.headers.get('user-agent')).toBe(
      'Sona/1.2.3 (https://github.com/nruizcano/sona)'
    )
  })

  it.each([
    [404, 'NOT_FOUND'],
    [429, 'RATE_LIMITED'],
    [500, 'SERVICE_UNAVAILABLE'],
    [503, 'SERVICE_UNAVAILABLE'],
    [403, 'SERVICE_UNAVAILABLE'],
    [400, 'INVALID_RESPONSE']
  ])('HTTP %i → %s', async (status, code) => {
    const { http } = client([() => jsonResponse({ message: 'x' }, status)])
    const error = await failure(http.getJson(URL_WITH_DATA))
    expect(error.code).toBe(code)
    expect(error.source).toBe('LRCLIB')
  })

  it('usa los estados de límite y de clave de cada fuente', async () => {
    const mb = client([() => jsonResponse({}, 503)], { rateLimitStatuses: [429, 503] })
    expect((await failure(mb.http.getJson(URL_WITH_DATA))).code).toBe('RATE_LIMITED')
    const auth = client([() => jsonResponse({}, 401)], { authFailureStatuses: [401, 403] })
    expect((await failure(auth.http.getJson(URL_WITH_DATA))).code).toBe('INVALID_API_KEY')
  })

  it('lee Retry-After en segundos', async () => {
    const { http } = client([() => jsonResponse({}, 429, { 'Retry-After': '30' })])
    const error = await failure(http.getJson(URL_WITH_DATA))
    expect(error.retryAfterMs).toBe(30_000)
  })

  it('red caída → NETWORK_ERROR', async () => {
    const { http } = client([
      () => {
        throw new TypeError(`fetch failed: ${URL_WITH_DATA.toString()}`)
      }
    ])
    const error = await failure(http.getJson(URL_WITH_DATA))
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.cause).toBeUndefined()
  })

  it('respuesta que no es JSON → INVALID_RESPONSE', async () => {
    const { http } = client([() => new Response('<html>mantenimiento</html>', { status: 200 })])
    expect((await failure(http.getJson(URL_WITH_DATA))).code).toBe('INVALID_RESPONSE')
  })

  it('los mensajes de error no incluyen la URL, los parámetros ni las cabeceras', async () => {
    for (const status of [404, 429, 500, 400]) {
      const { http } = client([() => jsonResponse({}, status)])
      const error = await failure(http.getJson(URL_WITH_DATA, { 'X-API-KEY': 'clave-secreta' }))
      expect(error.message).not.toMatch(/example\.org|canci|secreta|clave/i)
    }
  })
})

describe('createHttpJsonClient: reintento tras un fallo de conexión', () => {
  /** Error de undici al usar un socket keep-alive muerto tras un corte de red. */
  const socketError = (): TypeError =>
    new TypeError('fetch failed', {
      cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' })
    })

  /** Rutas que se usan una vez cada una, en orden. */
  function sequence(...steps: (() => Response)[]): Route[] {
    let index = 0
    return [
      () => {
        const step = steps[index++]
        if (!step) throw new Error('Petición de más')
        return step()
      }
    ]
  }

  it('primer intento por un socket muerto y el segundo responde → éxito', async () => {
    const { http, requests } = client(
      sequence(
        () => {
          throw socketError()
        },
        () => jsonResponse({ ok: true })
      )
    )
    await expect(http.getJson(URL_WITH_DATA)).resolves.toEqual({ ok: true })
    expect(requests).toHaveLength(2)
    expect(requests[1]?.url.toString()).toBe(URL_WITH_DATA.toString())
    expect(requests[1]?.headers.get('user-agent')).toBe(
      'Sona/1.2.3 (https://github.com/nruizcano/sona)'
    )
  })

  it('dos fallos de conexión seguidos → NETWORK_ERROR (solo un reintento)', async () => {
    const { http, requests } = client(
      sequence(
        () => {
          throw socketError()
        },
        () => {
          throw socketError()
        }
      )
    )
    const error = await failure(http.getJson(URL_WITH_DATA))
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.cause).toBeUndefined()
    expect(requests).toHaveLength(2)
  })

  it('el tiempo máximo de espera agotado no se reintenta', async () => {
    let calls = 0
    // Nunca responde: solo termina cuando la señal de tiempo máximo aborta.
    const hanging: FetchLike = (_input, init) => {
      calls++
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason as Error)
        })
      })
    }
    const http = createHttpJsonClient({
      source: 'LRCLIB',
      fetch: hanging,
      userAgent: buildUserAgent('1.2.3'),
      timeoutMs: 5
    })
    const error = await failure(http.getJson(URL_WITH_DATA))
    expect(error.code).toBe('NETWORK_ERROR')
    expect(calls).toBe(1)
  })

  it.each([503, 500, 404, 429])('HTTP %i no se reintenta', async (status) => {
    const { http, requests } = client([() => jsonResponse({}, status)])
    await failure(http.getJson(URL_WITH_DATA))
    expect(requests).toHaveLength(1)
  })

  it('el 503 de MusicBrainz (límite) sigue siendo RATE_LIMITED, sin reintento', async () => {
    const { http, requests } = client([() => jsonResponse({}, 503)], {
      rateLimitStatuses: [429, 503]
    })
    expect((await failure(http.getJson(URL_WITH_DATA))).code).toBe('RATE_LIMITED')
    expect(requests).toHaveLength(1)
  })

  it('el reintento pasa por la cola de la fuente: espera su turno de 1 s', async () => {
    const clock = createVirtualClock()
    const limiter = createRateLimiter({ minIntervalMs: 1000, now: clock.now, sleep: clock.sleep })
    const fake = createFakeFetch(
      sequence(
        () => {
          throw socketError()
        },
        () => jsonResponse({ first: true }),
        () => jsonResponse({ second: true })
      ),
      clock.now
    )
    const http = createHttpJsonClient({
      source: 'MusicBrainz',
      fetch: fake.fetch,
      userAgent: buildUserAgent('1.2.3'),
      limiter
    })
    const [first, second] = await Promise.all([
      http.getJson(URL_WITH_DATA),
      http.getJson(URL_WITH_DATA)
    ])
    // El reintento de la primera va a la cola detrás de la segunda.
    expect(first).toEqual({ second: true })
    expect(second).toEqual({ first: true })
    const origin = fake.requests[0]?.at ?? 0
    const starts = fake.requests.map((request) => request.at - origin)
    // Tres peticiones a la red, todas separadas al menos 1 s.
    expect(starts).toEqual([0, 1000, 2000])
  })
})

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-12-07T10:00:00Z')
  it('segundos, fecha HTTP o nada', () => {
    expect(parseRetryAfter('5', now)).toBe(5000)
    expect(parseRetryAfter('Mon, 07 Dec 2026 10:00:10 GMT', now)).toBe(10_000)
    expect(parseRetryAfter(null, now)).toBeUndefined()
    expect(parseRetryAfter('pronto', now)).toBeUndefined()
  })
})
