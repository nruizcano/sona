import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { IPC_ERROR_CODES, type IpcErrorCode } from '@shared/ipc/errors'
import { err } from '../test/sonaMock'
import { ERROR_MESSAGES, GENERIC_ERROR_TEXT, getErrorMessage } from './errorMessages'

/** Un error de ejemplo por código (con `details` cuando el código los tiene). */
const examples = {
  INVALID_INPUT: err('INVALID_INPUT', { issues: [{ path: 'id', code: 'invalid_type' }] }).error,
  INTERNAL: err('INTERNAL').error,
  NOT_FOUND: err('NOT_FOUND').error,
  CONFLICT: err('CONFLICT', { currentRevision: 3 }).error,
  CANCELLED: err('CANCELLED').error,
  NO_API_KEY: err('NO_API_KEY').error,
  INVALID_API_KEY: err('INVALID_API_KEY').error,
  BUDGET_EXCEEDED: err('BUDGET_EXCEEDED', { monthUsd: 4.2, limitEur: 5, estimateUsd: 1.1 }).error,
  CONFIRMATION_REQUIRED: err('CONFIRMATION_REQUIRED', { typicalUsd: 0.15, worstCaseUsd: 0.4 })
    .error,
  CREDIT_EXHAUSTED: err('CREDIT_EXHAUSTED').error,
  PROVIDER_LIMIT: err('PROVIDER_LIMIT').error
} satisfies Record<IpcErrorCode, unknown>

describe('ERROR_MESSAGES', () => {
  it('tiene una traducción por cada código de IPC_ERROR_CODES, y nada más', () => {
    expectTypeOf<keyof typeof ERROR_MESSAGES>().toEqualTypeOf<IpcErrorCode>()
    expect(Object.keys(ERROR_MESSAGES).sort()).toEqual([...IPC_ERROR_CODES].sort())
  })

  it.each(IPC_ERROR_CODES)('%s tiene un texto en español que no es el message técnico', (code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const message = getErrorMessage(examples[code])
    expect(message.text.trim()).not.toBe('')
    expect(message.text).not.toContain('mock')
    if (message.action) expect(message.action.label.trim()).not.toBe('')
  })

  it('usa el mensaje genérico y registra en consola los errores que son bugs', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(getErrorMessage(examples.INTERNAL).text).toBe(GENERIC_ERROR_TEXT)
    expect(getErrorMessage(examples.INVALID_INPUT).text).toBe(GENERIC_ERROR_TEXT)
    expect(consoleError).toHaveBeenCalledTimes(2)
  })

  it('no registra en consola los errores esperables', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    getErrorMessage(examples.CREDIT_EXHAUSTED)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('incluye las cantidades de los details con formato español', () => {
    expect(getErrorMessage(examples.CONFIRMATION_REQUIRED).text).toContain('0,15 USD')
    expect(getErrorMessage(examples.CONFIRMATION_REQUIRED).text).toContain('0,40 USD')
    expect(getErrorMessage(examples.BUDGET_EXCEEDED).text).toContain('5,00 €')
  })

  it('ofrece las acciones de la ADR 0006', () => {
    expect(getErrorMessage(examples.CREDIT_EXHAUSTED).action).toEqual({
      kind: 'openAnthropicConsole',
      label: 'Abrir consola'
    })
    expect(getErrorMessage(examples.INVALID_API_KEY).action?.kind).toBe('openSettings')
  })
})
