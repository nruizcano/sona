import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { SUPPORTED_LOCALES, type Locale } from '@shared/i18n/locales'
import { IPC_ERROR_CODES, type IpcError, type IpcErrorCode } from '@shared/ipc/errors'
import { getFormatters } from '../i18n/format'
import { createTestI18n } from '../test/render'
import { err } from '../test/sonaMock'
import { ERROR_MESSAGES, getErrorMessage, type UiErrorMessage } from './errorMessages'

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
  PROVIDER_LIMIT: err('PROVIDER_LIMIT').error,
  ENCRYPTION_UNAVAILABLE: err('ENCRYPTION_UNAVAILABLE').error,
  NETWORK_ERROR: err('NETWORK_ERROR').error,
  SERVICE_UNAVAILABLE: err('SERVICE_UNAVAILABLE').error,
  RATE_LIMITED: err('RATE_LIMITED').error
} satisfies Record<IpcErrorCode, unknown>

/** Traduce con una instancia nueva (las claves que faltan lanzan). */
function message(error: IpcError, locale: Locale): UiErrorMessage {
  const t = createTestI18n(locale).getFixedT(locale, 'errors')
  return getErrorMessage(error, { t, fmt: getFormatters(locale) })
}

// Intl separa la cantidad y la moneda con un espacio de no separación.
const nbsp = ' '

describe('ERROR_MESSAGES', () => {
  it('tiene una traducción por cada código de IPC_ERROR_CODES, y nada más', () => {
    expectTypeOf<keyof typeof ERROR_MESSAGES>().toEqualTypeOf<IpcErrorCode>()
    expect(Object.keys(ERROR_MESSAGES).sort()).toEqual([...IPC_ERROR_CODES].sort())
  })

  describe.each(SUPPORTED_LOCALES)('en %s', (locale) => {
    it.each(IPC_ERROR_CODES)('%s tiene un texto que no es el message técnico', (code) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const result = message(examples[code], locale)
      expect(result.text.trim()).not.toBe('')
      expect(result.text).not.toContain('mock')
      expect(result.text).not.toMatch(/\{\{|codes\.|actions\./)
      if (result.action) expect(result.action.label.trim()).not.toBe('')
    })
  })

  it.each([
    ['es', 'Algo ha fallado. Vuelve a intentarlo.'],
    ['en-GB', 'Something went wrong. Please try again.']
  ] as const)('%s: mensaje genérico y registro en consola para los bugs', (locale, generic) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(message(examples.INTERNAL, locale).text).toBe(generic)
    expect(message(examples.INVALID_INPUT, locale).text).toBe(generic)
    expect(consoleError).toHaveBeenCalledTimes(2)
  })

  it('no registra en consola los errores esperables', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    message(examples.CREDIT_EXHAUSTED, 'es')
    expect(consoleError).not.toHaveBeenCalled()
  })

  it.each([
    [
      'es',
      `Esta acción costará unos 0,15${nbsp}USD (como mucho 0,40${nbsp}USD). ¿Quieres continuar?`,
      `Esta acción superaría tu límite mensual de gasto en IA (5,00${nbsp}€). La IA queda en pausa hasta el mes que viene o hasta que subas el límite.`
    ],
    [
      'en-GB',
      `This action will cost about USD${nbsp}0.15 (at most USD${nbsp}0.40). Do you want to continue?`,
      'This action would exceed your monthly AI spending limit (€5.00). AI is paused until next month or until you raise the limit.'
    ]
  ] as const)(
    '%s: cantidades de los details con el formato del idioma',
    (locale, confirm, budget) => {
      expect(message(examples.CONFIRMATION_REQUIRED, locale).text).toBe(confirm)
      expect(message(examples.BUDGET_EXCEEDED, locale).text).toBe(budget)
    }
  )

  it.each([
    ['es', 'Abrir consola', 'Ir a Ajustes', 'Continuar'],
    ['en-GB', 'Open console', 'Go to Settings', 'Continue']
  ] as const)('%s: acciones de la ADR 0006', (locale, console_, settings, confirm) => {
    expect(message(examples.CREDIT_EXHAUSTED, locale).action).toEqual({
      kind: 'openAnthropicConsole',
      label: console_
    })
    expect(message(examples.INVALID_API_KEY, locale).action).toEqual({
      kind: 'openSettings',
      label: settings
    })
    expect(message(examples.NO_API_KEY, locale).action?.kind).toBe('openSettings')
    expect(message(examples.BUDGET_EXCEEDED, locale).action?.kind).toBe('openSettings')
    expect(message(examples.CONFIRMATION_REQUIRED, locale).action).toEqual({
      kind: 'confirm',
      label: confirm
    })
  })

  it('los textos en español aprobados no cambian', () => {
    expect(message(examples.NOT_FOUND, 'es').text).toBe(
      'No se ha encontrado. Puede que se haya borrado.'
    )
    expect(message(examples.CANCELLED, 'es').text).toBe('Operación cancelada.')
    expect(message(examples.CANCELLED, 'en-GB').text).toBe('Operation cancelled.')
  })
})
