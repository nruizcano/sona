/**
 * Aviso tras aplicar (o intentar) una restauración pedida desde Ajustes (ADR
 * 0017 D3). Se muestra siempre (respuesta 4 de la autora), en `whenReady`,
 * **antes** de crear la ventana y después del bucle de la ADR 0013 D5 si la BD
 * falló.
 *
 * Sin Electron: `showMessageBox` (= `dialog.showMessageBoxSync`) se inyecta.
 */
import type { TFunction } from 'i18next'
import type { Locale } from '@shared/i18n/locales'
import { formatDate } from './failureDialog'
import type { PendingRestoreResult } from './pendingRestore'

/** Lo que se pasa a `dialog.showMessageBoxSync` (sin ventana padre). */
export interface RestoreMessageBoxOptions {
  type: 'info' | 'warning'
  title: string
  message: string
  detail: string
  buttons: string[]
  defaultId: number
  cancelId: number
  noLink: true
}

export interface RestoreResultDialogDeps {
  result: PendingRestoreResult | null
  locale: Locale
  t: TFunction
  showMessageBox: (options: RestoreMessageBoxOptions) => number
}

/** Opciones del diálogo para un resultado, o null si no hubo restauración. */
export function restoreResultMessage(
  result: PendingRestoreResult | null,
  t: TFunction,
  locale: Locale
): RestoreMessageBoxOptions | null {
  if (!result) return null
  const common = {
    title: t('storage.title'),
    buttons: [t('storage.button.ok')],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  } as const
  if (result.status === 'restored') {
    return {
      ...common,
      buttons: [...common.buttons],
      type: 'info',
      message: t('storage.restoreDone.message', {
        date: formatDate(result.backupCreatedAt, locale)
      }),
      detail: t('storage.restoreDone.detail')
    }
  }
  return {
    ...common,
    buttons: [...common.buttons],
    type: 'warning',
    message: t('storage.restoreFailed.message'),
    detail: [t('storage.restoreFailed.detail'), t('storage.code', { code: result.code })].join(
      '\n\n'
    )
  }
}

/** Muestra el aviso si hubo restauración. Devuelve si se mostró. */
export function showRestoreResult({
  result,
  locale,
  t,
  showMessageBox
}: RestoreResultDialogDeps): boolean {
  const options = restoreResultMessage(result, t, locale)
  if (!options) return false
  showMessageBox(options)
  return true
}
