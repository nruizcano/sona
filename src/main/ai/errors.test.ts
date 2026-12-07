import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AnthropicError
} from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { classifyAnthropicError, describeAnthropicError, isCreditBalanceMessage } from './errors'

/** Error de la API tal como lo crea el SDK a partir de una respuesta HTTP. */
function apiError(status: number, type: string, message = 'mensaje', requestId = 'req_123') {
  return APIError.generate(
    status,
    { type: 'error', error: { type, message } },
    undefined,
    new Headers({ 'request-id': requestId })
  )
}

describe('classifyAnthropicError (ADR 0006 D1)', () => {
  it.each([
    [401, 'authentication_error', 'INVALID_API_KEY'],
    [403, 'permission_error', 'INVALID_API_KEY'],
    [402, 'billing_error', 'CREDIT_EXHAUSTED'],
    [429, 'rate_limit_error', 'RATE_LIMITED'],
    [500, 'api_error', 'SERVICE_UNAVAILABLE'],
    [503, 'api_error', 'SERVICE_UNAVAILABLE'],
    [504, 'timeout_error', 'SERVICE_UNAVAILABLE'],
    [529, 'overloaded_error', 'SERVICE_UNAVAILABLE'],
    // Respuestas que no esperamos de la API.
    [404, 'not_found_error', 'SERVICE_UNAVAILABLE'],
    [400, 'invalid_request_error', 'SERVICE_UNAVAILABLE'],
    [418, 'api_error', 'SERVICE_UNAVAILABLE']
  ] as const)('HTTP %i (%s) → %s', (status, type, expected) => {
    expect(classifyAnthropicError(apiError(status, type))).toBe(expected)
  })

  it('un 400 que habla del saldo de créditos es CREDIT_EXHAUSTED', () => {
    const error = apiError(
      400,
      'invalid_request_error',
      'Your credit balance is too low to access the Anthropic API.'
    )
    expect(classifyAnthropicError(error)).toBe('CREDIT_EXHAUSTED')
  })

  it('billing_error con otro estado también es CREDIT_EXHAUSTED', () => {
    expect(classifyAnthropicError(apiError(400, 'billing_error'))).toBe('CREDIT_EXHAUSTED')
  })

  it('sin conexión o tiempo de espera agotado → NETWORK_ERROR', () => {
    expect(classifyAnthropicError(new APIConnectionError({ message: 'fetch failed' }))).toBe(
      'NETWORK_ERROR'
    )
    expect(classifyAnthropicError(new APIConnectionTimeoutError())).toBe('NETWORK_ERROR')
  })

  it('un error que no es de la API devuelve null (es un bug: lo convierte dispatch)', () => {
    expect(classifyAnthropicError(new Error('bug'))).toBeNull()
    expect(classifyAnthropicError(new AnthropicError('otro'))).toBeNull()
    expect(classifyAnthropicError('texto')).toBeNull()
    expect(classifyAnthropicError(undefined)).toBeNull()
  })

  it('una cancelación propia (APIUserAbortError) es un APIError sin estado → SERVICE_UNAVAILABLE', () => {
    // No cancelamos peticiones de prueba; si pasara, no es culpa de la clave.
    expect(classifyAnthropicError(new APIUserAbortError())).toBe('SERVICE_UNAVAILABLE')
  })
})

describe('isCreditBalanceMessage', () => {
  it('reconoce el mensaje sin distinguir mayúsculas', () => {
    expect(isCreditBalanceMessage('Your CREDIT BALANCE is too low')).toBe(true)
    expect(isCreditBalanceMessage('prompt is too long')).toBe(false)
    expect(isCreditBalanceMessage(null)).toBe(false)
    expect(isCreditBalanceMessage(undefined)).toBe(false)
  })
})

describe('describeAnthropicError', () => {
  it('da clase, estado, tipo y request-id, pero no el mensaje de la API', () => {
    const text = describeAnthropicError(apiError(401, 'authentication_error', 'invalid x-api-key'))
    expect(text).toBe('AuthenticationError status=401 type=authentication_error request-id=req_123')
    expect(text).not.toContain('invalid x-api-key')
  })

  it('para errores que no son de la API, solo el nombre', () => {
    expect(describeAnthropicError(new APIConnectionError({ message: 'x' }))).toBe(
      'APIConnectionError status=-'
    )
    expect(describeAnthropicError(new TypeError('secreto'))).toBe('TypeError')
    expect(describeAnthropicError(42)).toBe('number')
  })
})
