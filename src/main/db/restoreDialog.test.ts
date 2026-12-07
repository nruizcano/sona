import { describe, expect, it, vi } from 'vitest'
import { createMainI18n } from '../i18n/index'
import { restoreResultMessage, showRestoreResult } from './restoreDialog'

const DATE = new Date(Date.UTC(2026, 11, 1, 9, 15, 0))

describe('aviso tras restaurar una copia (ADR 0017 D3)', () => {
  it('sin restauración no muestra nada', () => {
    const showMessageBox = vi.fn(() => 0)
    const i18n = createMainI18n('es')
    expect(showRestoreResult({ result: null, locale: 'es', t: i18n.t, showMessageBox })).toBe(false)
    expect(showMessageBox).not.toHaveBeenCalled()
  })

  it('si fue bien, lo dice siempre (info) con la fecha de la copia, en es', () => {
    const showMessageBox = vi.fn(() => 0)
    const i18n = createMainI18n('es')
    showRestoreResult({
      result: { status: 'restored', backupCreatedAt: DATE },
      locale: 'es',
      t: i18n.t,
      showMessageBox
    })
    const date = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
      DATE
    )
    expect(showMessageBox).toHaveBeenCalledExactlyOnceWith({
      type: 'info',
      title: 'Sona',
      message: `Se ha restaurado la copia del ${date}.`,
      detail:
        'Tu base de datos anterior se ha guardado en la carpeta de copias (backups\\previous).',
      buttons: ['Aceptar'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
  })

  it('si fue bien, en en-GB', () => {
    const i18n = createMainI18n('en-GB')
    const options = restoreResultMessage(
      { status: 'restored', backupCreatedAt: DATE },
      i18n.t,
      'en-GB'
    )
    const date = new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(DATE)
    expect(options).toMatchObject({
      type: 'info',
      message: `The backup from ${date} has been restored.`,
      detail: 'Your previous database has been kept in the backups folder (backups\\previous).',
      buttons: ['OK']
    })
  })

  it.each([
    [
      'es',
      'No se ha podido restaurar la copia.',
      'Sona sigue con la base de datos que tenías; no se ha cambiado nada.\n\nCódigo: BACKUP_INVALID'
    ],
    [
      'en-GB',
      "The backup couldn't be restored.",
      'Sona is still using the database you had; nothing has been changed.\n\nCode: BACKUP_INVALID'
    ]
  ] as const)(
    'si falló, aviso (warning) con el código técnico, en %s',
    (locale, message, detail) => {
      const i18n = createMainI18n(locale)
      expect(
        restoreResultMessage({ status: 'failed', code: 'BACKUP_INVALID' }, i18n.t, locale)
      ).toEqual({
        type: 'warning',
        title: 'Sona',
        message,
        detail,
        buttons: [locale === 'es' ? 'Aceptar' : 'OK'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
    }
  )
})
