/**
 * Prueba de la clave de la API de Claude (H-070 CA1, SONA-29).
 *
 * Pide la lista de modelos (`GET /v1/models`, `client.models.list`): exige una
 * clave válida y **no gasta tokens**. El cliente se crea con la clave recibida
 * en cada prueba (no se guarda en ningún sitio) y se inyecta para los tests:
 * en los tests no se llama nunca a la red.
 *
 * La clave nunca se escribe en el log ni en el resultado: si falla, solo se
 * registra la clase y el estado del error (`describeAnthropicError`).
 */
import Anthropic, { type ClientOptions } from '@anthropic-ai/sdk'
import { classifyAnthropicError, describeAnthropicError, type AnthropicErrorCode } from './errors'

/** URL fija de la API: así `ANTHROPIC_BASE_URL` del entorno no puede desviar la clave a otro sitio. */
export const ANTHROPIC_API_BASE_URL = 'https://api.anthropic.com'
/** Espera máxima por intento. La usuaria está esperando delante del botón "Probar". */
export const KEY_TEST_TIMEOUT_MS = 10_000
/** Un reintento ante fallos temporales (red, 5xx, 429), no los dos del SDK por defecto. */
export const KEY_TEST_MAX_RETRIES = 1

/** Lo que la prueba usa del cliente (`Anthropic`): para inyectar un doble en los tests. */
export interface AnthropicModelsClient {
  models: { list(params?: { limit?: number }): PromiseLike<unknown> }
}

export type AnthropicClientFactory = (options: ClientOptions) => AnthropicModelsClient

/** Por defecto, el cliente oficial. */
export const createAnthropicClient: AnthropicClientFactory = (options) => new Anthropic(options)

export interface KeyTesterLogger {
  warn: (message: string) => void
}

export interface KeyTesterDeps {
  createClient?: AnthropicClientFactory
  logger?: KeyTesterLogger
}

/**
 * Errores que puede dar la prueba. `PROVIDER_LIMIT` no está: listar modelos no
 * gasta, así que la API no debería devolverlo; si lo hiciera, la clave es
 * válida (autentica) y la prueba da "Funciona" (el límite lo avisará la
 * pasarela al usar la IA). Así el canal `ai:testKey` no cambia de errores.
 */
export type KeyTestErrorCode = Exclude<AnthropicErrorCode, 'PROVIDER_LIMIT'>

export type KeyTestResult = { ok: true } | { ok: false; code: KeyTestErrorCode }

/** Prueba una clave contra la API. */
export type AnthropicKeyTester = (apiKey: string) => Promise<KeyTestResult>

/** Opciones del cliente para una prueba (exportado para los tests). */
export function keyTestClientOptions(apiKey: string): ClientOptions {
  return {
    apiKey,
    baseURL: ANTHROPIC_API_BASE_URL,
    timeout: KEY_TEST_TIMEOUT_MS,
    maxRetries: KEY_TEST_MAX_RETRIES,
    // El SDK ya oculta las cabeceras de autenticación en su log; además, aquí no registra nada.
    logLevel: 'off'
  }
}

export function createAnthropicKeyTester(deps: KeyTesterDeps = {}): AnthropicKeyTester {
  const createClient = deps.createClient ?? createAnthropicClient
  const logger: KeyTesterLogger = deps.logger ?? console

  return async (apiKey) => {
    const client = createClient(keyTestClientOptions(apiKey))
    try {
      await client.models.list({ limit: 1 })
      return { ok: true }
    } catch (error) {
      const code = classifyAnthropicError(error)
      // No es un error de la API (un bug): que lo convierta `dispatch` en INTERNAL.
      if (code === null) throw error
      if (code === 'PROVIDER_LIMIT') {
        logger.warn('[ai] La clave es válida, pero la cuenta ha llegado a su límite de gasto')
        return { ok: true }
      }
      logger.warn(
        `[ai] La prueba de la clave ha fallado (${code}): ${describeAnthropicError(error)}`
      )
      return { ok: false, code }
    }
  }
}
