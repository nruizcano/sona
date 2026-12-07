/**
 * Clasificación de los errores de la API de Anthropic (ADR 0006 D1) en códigos
 * del contrato IPC. La usan la pasarela de IA (`gateway.ts`) y la prueba de la
 * clave (`keyTester.ts`).
 *
 * Usa las clases tipadas de `@anthropic-ai/sdk` 1.17.0 (`core/error`), de la
 * más específica a la menos, y el `error_code` estable que trae el cuerpo del
 * error cuando existe (`APIError.errorCode`). Solo cuando no hay nada mejor se
 * mira el **texto** del mensaje (el SDK avisa de que su redacción puede
 * cambiar): esa detección está aislada en `classifyProviderMessage`, con sus
 * tests, para poder cambiarla sin tocar lo demás (ADR 0006 D1,
 * `classifyProviderError`).
 */
import {
  APIConnectionError,
  APIError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError
} from '@anthropic-ai/sdk'
import type { IpcErrorCode } from '@shared/ipc/errors'

/** Códigos en que puede acabar un error de la API de Anthropic. */
export type AnthropicErrorCode = Extract<
  IpcErrorCode,
  | 'INVALID_API_KEY'
  | 'CREDIT_EXHAUSTED'
  | 'PROVIDER_LIMIT'
  | 'NETWORK_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'RATE_LIMITED'
>

/**
 * Mensajes técnicos de cada código (log y DevTools; la interfaz traduce el
 * código, ADR 0008 D7). Nunca incluyen la clave ni el mensaje original.
 */
export const ANTHROPIC_ERROR_MESSAGES: Record<AnthropicErrorCode, string> = {
  INVALID_API_KEY: 'Anthropic rechaza la clave',
  CREDIT_EXHAUSTED: 'La cuenta de Anthropic no tiene saldo',
  PROVIDER_LIMIT: 'Se ha alcanzado el límite de gasto fijado en la consola de Anthropic',
  NETWORK_ERROR: 'No se ha podido conectar con Anthropic',
  SERVICE_UNAVAILABLE: 'Anthropic no está disponible o ha respondido algo inesperado',
  RATE_LIMITED: 'Anthropic limita las peticiones'
}

/**
 * `error_code` (estables) de límites de gasto del proveedor: el umbral mensual
 * del nivel de uso de la organización y el límite de su contrato. Llegan como
 * 429 (subclases de `RateLimitError`), pero no se arreglan esperando un poco.
 */
export const PROVIDER_SPEND_LIMIT_ERROR_CODES: readonly string[] = [
  'enforced_spend_limit_reached',
  'contract_spend_limit_reached'
]

/** Un mensaje que habla del saldo de créditos (*credit balance*). */
export function isCreditBalanceMessage(message: string | null | undefined): boolean {
  return typeof message === 'string' && /credit balance/i.test(message)
}

/**
 * Un mensaje de límite de gasto de la organización o del espacio de trabajo
 * fijado en la consola. La forma observada es "You have reached your specified
 * (workspace) API usage limits. You will regain access on …".
 */
export function isProviderSpendLimitMessage(message: string | null | undefined): boolean {
  return typeof message === 'string' && /\b(?:usage|spend(?:ing)?) limits?\b/i.test(message)
}

/**
 * Detección **por texto** (ADR 0006 D1, `classifyProviderError`): saldo
 * agotado o límite de gasto del proveedor a partir del mensaje de un 400 o un
 * 429. `null` si el mensaje no dice ninguna de las dos cosas.
 */
export function classifyProviderMessage(
  message: string | null | undefined
): Extract<AnthropicErrorCode, 'CREDIT_EXHAUSTED' | 'PROVIDER_LIMIT'> | null {
  if (isCreditBalanceMessage(message)) return 'CREDIT_EXHAUSTED'
  if (isProviderSpendLimitMessage(message)) return 'PROVIDER_LIMIT'
  return null
}

/**
 * Código IPC de un error del SDK de Anthropic, o `null` si no es un error de la
 * API (un bug nuestro: quien llama lo deja subir y `dispatch` lo convierte en
 * `INTERNAL`).
 */
export function classifyAnthropicError(error: unknown): AnthropicErrorCode | null {
  // Sin conexión, DNS, TLS o tiempo de espera (`APIConnectionTimeoutError` hereda de esta).
  if (error instanceof APIConnectionError) return 'NETWORK_ERROR'
  // 401: clave mal escrita, revocada o de otra organización.
  if (error instanceof AuthenticationError) return 'INVALID_API_KEY'
  // 403: la clave existe pero no tiene permiso; para la usuaria, no sirve.
  if (error instanceof PermissionDeniedError) return 'INVALID_API_KEY'
  // 402 o `billing_error`: sin saldo (la autora recarga a mano, ADR 0006 D1).
  if (error instanceof PaymentRequiredError) return 'CREDIT_EXHAUSTED'
  if (error instanceof APIError && error.type === 'billing_error') return 'CREDIT_EXHAUSTED'
  // Límites de gasto del proveedor con `error_code` estable.
  if (
    error instanceof APIError &&
    error.errorCode !== null &&
    PROVIDER_SPEND_LIMIT_ERROR_CODES.includes(error.errorCode)
  ) {
    return 'PROVIDER_LIMIT'
  }
  // 400 o 429 sin `error_code` conocido: se mira el texto.
  if (error instanceof BadRequestError || error instanceof RateLimitError) {
    const byMessage = classifyProviderMessage(error.apiMessage)
    if (byMessage) return byMessage
  }
  // 429.
  if (error instanceof RateLimitError) return 'RATE_LIMITED'
  // 5xx, incluidos 503 y 529 (sobrecarga).
  if (error instanceof InternalServerError) return 'SERVICE_UNAVAILABLE'
  // Cualquier otra respuesta de la API que no esperamos (404, 400 de otro tipo…).
  if (error instanceof APIError) return 'SERVICE_UNAVAILABLE'
  return null
}

/**
 * Descripción segura de un error de la API para el log de `main`: clase,
 * estado HTTP, tipo, `error_code` y `request-id`. Nunca el mensaje completo ni
 * las cabeceras (por si arrastraran datos de la petición).
 */
export function describeAnthropicError(error: unknown): string {
  if (!(error instanceof APIError)) {
    return error instanceof Error ? error.name : typeof error
  }
  const parts = [error.name, `status=${String(error.status ?? '-')}`]
  if (error.type) parts.push(`type=${error.type}`)
  if (error.errorCode) parts.push(`error_code=${error.errorCode}`)
  if (error.requestID) parts.push(`request-id=${error.requestID}`)
  return parts.join(' ')
}
