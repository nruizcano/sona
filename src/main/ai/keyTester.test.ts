import Anthropic, { APIConnectionError, APIError, type ClientOptions } from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import {
  ANTHROPIC_API_BASE_URL,
  KEY_TEST_MAX_RETRIES,
  KEY_TEST_TIMEOUT_MS,
  createAnthropicKeyTester,
  keyTestClientOptions,
  type AnthropicClientFactory
} from './keyTester'

/** Clave de prueba (no es real). */
const KEY = 'sk-ant-api03-test-0123456789abcdef'

function loggerSpy() {
  return { warn: vi.fn<(message: string) => void>() }
}

/** Cliente falso: `models.list` hace lo que diga `list`. */
function fakeFactory(list: () => Promise<unknown>) {
  const listSpy = vi.fn(list)
  const createClient = vi.fn<AnthropicClientFactory>(() => ({ models: { list: listSpy } }))
  return { createClient, listSpy }
}

/** Todo lo que registra el logger, en un texto. */
function logged(logger: ReturnType<typeof loggerSpy>): string {
  return logger.warn.mock.calls.flat().join('\n')
}

describe('keyTestClientOptions', () => {
  it('fija la URL de la API, un tiempo de espera corto, un reintento y sin log del SDK', () => {
    expect(keyTestClientOptions(KEY)).toEqual({
      apiKey: KEY,
      baseURL: ANTHROPIC_API_BASE_URL,
      timeout: KEY_TEST_TIMEOUT_MS,
      maxRetries: KEY_TEST_MAX_RETRIES,
      logLevel: 'off'
    })
    expect(ANTHROPIC_API_BASE_URL).toBe('https://api.anthropic.com')
  })
})

describe('createAnthropicKeyTester (con un cliente falso)', () => {
  it('crea el cliente con la clave y pide un solo modelo', async () => {
    const { createClient, listSpy } = fakeFactory(() => Promise.resolve({ data: [] }))
    const testKey = createAnthropicKeyTester({ createClient, logger: loggerSpy() })
    await expect(testKey(KEY)).resolves.toEqual({ ok: true })
    expect(createClient).toHaveBeenCalledWith(keyTestClientOptions(KEY))
    expect(listSpy).toHaveBeenCalledWith({ limit: 1 })
  })

  it.each([
    [
      APIError.generate(401, { error: { type: 'authentication_error' } }, undefined, new Headers()),
      'INVALID_API_KEY'
    ],
    [
      APIError.generate(529, { error: { type: 'overloaded_error' } }, undefined, new Headers()),
      'SERVICE_UNAVAILABLE'
    ],
    [
      APIError.generate(429, { error: { type: 'rate_limit_error' } }, undefined, new Headers()),
      'RATE_LIMITED'
    ],
    [new APIConnectionError({ message: 'fetch failed' }), 'NETWORK_ERROR']
  ] as const)(
    'si la API falla devuelve el código (%s → %s) y lo registra sin la clave',
    async (error, code) => {
      const logger = loggerSpy()
      const { createClient } = fakeFactory(() => Promise.reject(error))
      const testKey = createAnthropicKeyTester({ createClient, logger })
      const result = await testKey(KEY)
      expect(result).toEqual({ ok: false, code })
      expect(JSON.stringify(result)).not.toContain(KEY)
      expect(logger.warn).toHaveBeenCalledOnce()
      expect(logged(logger)).not.toContain(KEY)
    }
  )

  it('un error que no es de la API sube tal cual (dispatch lo convierte en INTERNAL)', async () => {
    const bug = new TypeError('bug')
    const { createClient } = fakeFactory(() => Promise.reject(bug))
    const testKey = createAnthropicKeyTester({ createClient, logger: loggerSpy() })
    await expect(testKey(KEY)).rejects.toBe(bug)
  })
})

/**
 * Con el cliente **real** del SDK y un `fetch` falso: comprueba que las clases
 * de error y la petición son las que esperamos, sin red.
 */
describe('createAnthropicKeyTester (con el SDK real y fetch falso)', () => {
  function realClient(
    respond: (url: string, init: RequestInit | undefined) => Promise<Response>,
    overrides: Partial<ClientOptions> = {}
  ) {
    const requests: { url: string; init: RequestInit | undefined }[] = []
    const fetchSpy = vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString()
      requests.push({ url, init })
      return respond(url, init)
    })
    const createClient: AnthropicClientFactory = (options) =>
      new Anthropic({ ...options, ...overrides, fetch: fetchSpy })
    return { createClient, fetchSpy, requests }
  }

  const json = (status: number, body: unknown) =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', 'request-id': 'req_test' }
      })
    )

  it('pide GET /v1/models?limit=1 a api.anthropic.com con la clave en Authorization', async () => {
    const { createClient, fetchSpy, requests } = realClient(() =>
      json(200, { data: [], has_more: false, first_id: null, last_id: null })
    )
    const testKey = createAnthropicKeyTester({ createClient, logger: loggerSpy() })
    await expect(testKey(KEY)).resolves.toEqual({ ok: true })
    expect(fetchSpy).toHaveBeenCalledOnce()
    const { url, init } = requests[0] ?? {}
    expect(url).toBe('https://api.anthropic.com/v1/models?limit=1')
    expect(init?.method?.toUpperCase()).toBe('GET')
    // El SDK 1.17 envía la clave como `Authorization: Bearer …` (no `x-api-key`).
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${KEY}`)
  })

  it('401 → INVALID_API_KEY sin reintentar y sin la clave en el log', async () => {
    const logger = loggerSpy()
    const { createClient, fetchSpy } = realClient(() =>
      json(401, {
        type: 'error',
        error: { type: 'authentication_error', message: 'invalid x-api-key' }
      })
    )
    const testKey = createAnthropicKeyTester({ createClient, logger })
    await expect(testKey(KEY)).resolves.toEqual({ ok: false, code: 'INVALID_API_KEY' })
    expect(fetchSpy).toHaveBeenCalledOnce()
    expect(logged(logger)).toContain('AuthenticationError status=401')
    expect(logged(logger)).not.toContain(KEY)
  })

  it('529 → SERVICE_UNAVAILABLE', async () => {
    const { createClient } = realClient(
      () =>
        json(529, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }),
      { maxRetries: 0 }
    )
    const testKey = createAnthropicKeyTester({ createClient, logger: loggerSpy() })
    await expect(testKey(KEY)).resolves.toEqual({ ok: false, code: 'SERVICE_UNAVAILABLE' })
  })

  it('sin red (fetch rechaza) → NETWORK_ERROR', async () => {
    const { createClient } = realClient(() => Promise.reject(new TypeError('fetch failed')), {
      maxRetries: 0
    })
    const testKey = createAnthropicKeyTester({ createClient, logger: loggerSpy() })
    await expect(testKey(KEY)).resolves.toEqual({ ok: false, code: 'NETWORK_ERROR' })
  })
})

describe('createAnthropicKeyTester: límite de gasto del proveedor', () => {
  it('PROVIDER_LIMIT → la clave funciona (autentica); el límite lo avisa la pasarela', async () => {
    const error = APIError.generate(
      429,
      {
        type: 'error',
        error: {
          type: 'rate_limit_error',
          message: 'Limit',
          details: { error_code: 'enforced_spend_limit_reached' }
        }
      },
      undefined,
      new Headers()
    )
    const { createClient } = fakeFactory(() => Promise.reject(error))
    const logger = loggerSpy()
    const testKey = createAnthropicKeyTester({ createClient, logger })
    await expect(testKey(KEY)).resolves.toEqual({ ok: true })
    expect(logger.warn).toHaveBeenCalledOnce()
    expect(logged(logger)).not.toContain(KEY)
  })
})
