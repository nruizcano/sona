import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { SUPPORTED_LOCALES, type Locale } from '@shared/i18n/locales'
import {
  AI_RESPONSE_FAILURES,
  IPC_ERROR_CODES,
  type IpcError,
  type IpcErrorCode
} from '@shared/ipc/errors'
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
  BUDGET_EXCEEDED: err('BUDGET_EXCEEDED', {
    monthUsd: 4.2,
    monthEur: 3.89,
    limitEur: 5,
    limitUsd: 5.4,
    estimateUsd: 1.3,
    estimateEur: 1.2
  }).error,
  CONFIRMATION_REQUIRED: err('CONFIRMATION_REQUIRED', {
    typicalUsd: 0.15,
    worstCaseUsd: 0.4,
    typicalEur: 0.14,
    worstCaseEur: 0.37
  }).error,
  CREDIT_EXHAUSTED: err('CREDIT_EXHAUSTED').error,
  PROVIDER_LIMIT: err('PROVIDER_LIMIT').error,
  AI_SONG_UNKNOWN: err('AI_SONG_UNKNOWN').error,
  AI_NO_SOURCES: err('AI_NO_SOURCES').error,
  AI_RESPONSE_UNUSABLE: err('AI_RESPONSE_UNUSABLE', { reason: 'refusal' }).error,
  AI_NOT_APPLICABLE: err('AI_NOT_APPLICABLE').error,
  ENCRYPTION_UNAVAILABLE: err('ENCRYPTION_UNAVAILABLE').error,
  NETWORK_ERROR: err('NETWORK_ERROR').error,
  SERVICE_UNAVAILABLE: err('SERVICE_UNAVAILABLE').error,
  RATE_LIMITED: err('RATE_LIMITED').error,
  SONG_ALREADY_EXISTS: err('SONG_ALREADY_EXISTS', {
    songId: '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
  }).error,
  SCORE_NEWER_VERSION: err('SCORE_NEWER_VERSION').error,
  SCORE_UNREADABLE: err('SCORE_UNREADABLE').error,
  BACKUP_INVALID: err('BACKUP_INVALID').error,
  BACKUP_NEWER_VERSION: err('BACKUP_NEWER_VERSION').error,
  DISK_FULL: err('DISK_FULL', { requiredMb: 1234.2 }).error,
  FILE_ACCESS_DENIED: err('FILE_ACCESS_DENIED').error,
  OPEN_FOLDER_FAILED: err('OPEN_FOLDER_FAILED').error,
  RESTORE_ALREADY_PENDING: err('RESTORE_ALREADY_PENDING').error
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
      `Esta acción costará unos 0,14${nbsp}€ (como mucho 0,37${nbsp}€), aprox. ¿Quieres continuar?`,
      `Esta acción (hasta 1,20${nbsp}€, aprox.) superaría tu límite mensual de gasto en IA (5,00${nbsp}€). Este mes llevas 3,89${nbsp}€. Sube el límite en Ajustes o espera al mes que viene; el resto de Sona sigue funcionando.`
    ],
    [
      'en-GB',
      'This action will cost about €0.14 (at most €0.37), approx. Do you want to continue?',
      'This action (up to €1.20, approx.) would exceed your monthly AI spending limit (€5.00). You have spent €3.89 this month. Raise the limit in Settings or wait until next month; the rest of Sona keeps working.'
    ]
  ] as const)(
    '%s: importes de los details en euros, con el formato del idioma (H-073)',
    (locale, confirm, budget) => {
      expect(message(examples.CONFIRMATION_REQUIRED, locale).text).toBe(confirm)
      expect(message(examples.BUDGET_EXCEEDED, locale).text).toBe(budget)
    }
  )

  it.each([
    [
      'es',
      /sin saldo\. Recarga créditos en la consola de Anthropic.*el resto de Sona sigue funcionando/
    ],
    ['en-GB', /run out of credit\. Top up your credit in the Anthropic console.*keeps working/]
  ] as const)('%s: el saldo agotado se explica y remite a la consola (CA5)', (locale, text) => {
    expect(message(examples.CREDIT_EXHAUSTED, locale).text).toMatch(text)
  })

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

  it.each([
    ['es', 'No hay espacio suficiente en el disco. Libera al menos 1235 MB y vuelve a intentarlo.'],
    ['en-GB', 'There is not enough space on the disk. Free up at least 1,235 MB and try again.']
  ] as const)(
    '%s: DISK_FULL dice los MB que hacen falta, con Intl (ADR 0017 D3)',
    (locale, text) => {
      const result = message(examples.DISK_FULL, locale)
      expect(result.text).toBe(text)
      expect(result.action).toBeUndefined()
    }
  )

  it('los errores de las copias no ofrecen acción (la pantalla tiene sus botones)', () => {
    for (const code of [
      'BACKUP_INVALID',
      'BACKUP_NEWER_VERSION',
      'FILE_ACCESS_DENIED',
      'OPEN_FOLDER_FAILED',
      'RESTORE_ALREADY_PENDING'
    ] as const) {
      expect(message(examples[code], 'es').action).toBeUndefined()
    }
  })

  it.each([
    ['es', 'Esta canción ya está en tu librería, así que no se ha creado otra.'],
    ['en-GB', 'This song is already in your library, so another one was not created.']
  ] as const)('%s: SONG_ALREADY_EXISTS sin acción (P2 ofrece abrir su ficha)', (locale, text) => {
    const result = message(examples.SONG_ALREADY_EXISTS, locale)
    expect(result.text).toBe(text)
    expect(result.action).toBeUndefined()
  })

  it.each([
    ['es', /Esta consulta sí ha gastado un poco de saldo/],
    ['en-GB', /This request did use a little of your credit/]
  ] as const)('%s: los errores de la IA ya cobrados lo dicen, con cada motivo', (locale, paid) => {
    expect(message(examples.AI_SONG_UNKNOWN, locale).text).toMatch(paid)
    expect(message(examples.AI_NO_SOURCES, locale).text).toMatch(paid)
    for (const reason of AI_RESPONSE_FAILURES) {
      expect(message(err('AI_RESPONSE_UNUSABLE', { reason }).error, locale).text).toMatch(paid)
    }
    // No se ha llegado a llamar a la IA: no ha gastado nada.
    expect(message(examples.AI_NOT_APPLICABLE, locale).text).not.toMatch(paid)
  })

  it('los textos en español aprobados no cambian', () => {
    expect(message(examples.NOT_FOUND, 'es').text).toBe(
      'No se ha encontrado. Puede que se haya borrado.'
    )
    expect(message(examples.CANCELLED, 'es').text).toBe('Operación cancelada.')
    expect(message(examples.CANCELLED, 'en-GB').text).toBe('Operation cancelled.')
  })
})
