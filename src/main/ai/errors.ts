/**
 * Clasificación de los errores de la API de Anthropic (ADR 0006 D1,
 * `classifyProviderError`) en códigos del contrato IPC.
 *
 * Usa las clases tipadas de `@anthropic-ai/sdk` 1.17.0 (`core/error`), de la
 * más específica a la menos. Solo la detección de "sin saldo" por un 400 mira
 * el texto del mensaje (la ADR 0006 D1 lo documenta como la forma más
 * habitual); está aislada en `isCreditBalanceMessage` para poder cambiarla.
 *
 * La usará también la pasarela de IA (`gateway.ts`, ADR 0006 D1).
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
  'INVALID_API_KEY' | 'CREDIT_EXHAUSTED' | 'NETWORK_ERROR' | 'SERVICE_UNAVAILABLE' | 'RATE_LIMITED'
>

/** Un 400 cuyo mensaje habla del saldo de créditos (*credit balance*). */
export function isCreditBalanceMessage(message: string | null | undefined): boolean {
  return typeof message === 'string' && /credit balance/i.test(message)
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
  if (error instanceof BadRequestError && isCreditBalanceMessage(error.apiMessage)) {
    return 'CREDIT_EXHAUSTED'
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
 * estado HTTP, tipo y `request-id`. Nunca el mensaje completo ni las cabeceras
 * (por si arrastraran datos de la petición).
 */
export function describeAnthropicError(error: unknown): string {
  if (!(error instanceof APIError)) {
    return error instanceof Error ? error.name : typeof error
  }
  const parts = [error.name, `status=${String(error.status ?? '-')}`]
  if (error.type) parts.push(`type=${error.type}`)
  if (error.requestID) parts.push(`request-id=${error.requestID}`)
  return parts.join(' ')
}
