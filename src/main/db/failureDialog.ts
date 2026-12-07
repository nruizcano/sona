/**
 * Diálogo nativo cuando la BD no está disponible al arrancar (ADR 0013 D5 y D6).
 * Se muestra en `app.whenReady()`, **antes** de crear la ventana y de registrar
 * los handlers IPC, y se repite hasta que la BD abre o la usuaria sale: no hay
 * modo degradado navegable.
 *
 * Sin Electron: `showMessageBox` (= `dialog.showMessageBoxSync`), abrir la
 * carpeta (= `shell.openPath`) y el reintento se inyectan, para poder testear el
 * bucle con un diálogo falso.
 */
import type { TFunction } from 'i18next'
import type { Locale } from '@shared/i18n/locales'
import {
  listRecoveryBackups,
  moveDatabaseToDamaged as moveToDamaged,
  restoreBackup as restoreBackupFile,
  type BackupInfo
} from './backup'
import { classifyStorageError, safeErrorMessage, type StorageFailure } from './failure'
import type { StorageLogger, StorageReady, StorageRuntime } from './startup'

/** Lo que se pasa a `dialog.showMessageBoxSync` (sin ventana padre). */
export interface StorageMessageBoxOptions {
  type: 'error' | 'warning' | 'question'
  title: string
  message: string
  detail: string
  buttons: string[]
  defaultId: number
  cancelId: number
  noLink: true
}

export interface StorageRecoveryDeps {
  /** Fallo del primer arranque. */
  failure: StorageFailure
  userDataDir: string
  /** Idioma efectivo (fechas y números de los textos). */
  locale: Locale
  /** `t` de la instancia de i18next de `main`. */
  t: TFunction
  /** `dialog.showMessageBoxSync(options)`: índice del botón pulsado. */
  showMessageBox: (options: StorageMessageBoxOptions) => number
  /** `shell.openPath(userDataDir)`. */
  openDataFolder: () => void
  /**
   * Vuelve a ejecutar `startStorage` (`restored: true` tras restaurar una copia;
   * `startEmpty: true` tras confirmar "Empezar con una base de datos vacía").
   */
  retry: (options: { restored: boolean; startEmpty: boolean }) => StorageRuntime
  logger?: StorageLogger
  // Para los tests (por defecto, las de backup.ts).
  /** Copias que se ofrecen: las de migración y las periódicas, más reciente primero (ADR 0017 D2). */
  listBackups?: (userDataDir: string) => BackupInfo[]
  restoreBackup?: (userDataDir: string, backupPath: string) => void
  moveDatabaseToDamaged?: (userDataDir: string) => string[]
}

export type StorageRecoveryOutcome = { status: 'ready'; storage: StorageReady } | { status: 'quit' }

type Action = 'retry' | 'openFolder' | 'quit' | 'restore' | 'startEmpty'

/** Copias que se ofrecen en "Elegir otra…" (una por botón). */
const MAX_BACKUP_CHOICES = 3

/** Fecha y hora de una copia en el idioma de la app (también en `restoreDialog.ts`). */
export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatMegabytes(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 0
  }).format(value)
}

interface FailureView {
  type: StorageMessageBoxOptions['type']
  message: string
  /** Texto del detalle antes de "Código: …" (vacío en `unknown`). */
  detail: string
  actions: Action[]
}

function viewOf(
  failure: StorageFailure,
  t: TFunction,
  locale: Locale,
  newestBackup: BackupInfo | undefined
): FailureView {
  switch (failure.kind) {
    case 'locked':
      return {
        type: 'error',
        message: t('storage.locked.message'),
        detail: t('storage.locked.detail'),
        actions: ['retry', 'quit']
      }
    case 'inaccessible':
      return {
        type: 'error',
        message: t('storage.inaccessible.message'),
        detail: t('storage.inaccessible.detail'),
        actions: ['retry', 'openFolder', 'quit']
      }
    case 'disk-full':
      return {
        type: 'error',
        message: t('storage.diskFull.message'),
        detail: t('storage.diskFull.detail', {
          required: formatMegabytes(failure.requiredMb ?? 50, locale)
        }),
        actions: ['retry', 'openFolder', 'quit']
      }
    case 'corrupt':
      return newestBackup
        ? {
            type: 'error',
            message: t('storage.corrupt.message'),
            detail: t('storage.corrupt.detailWithBackup', {
              date: formatDate(newestBackup.createdAt, locale)
            }),
            actions: ['restore', 'openFolder', 'quit']
          }
        : {
            type: 'error',
            message: t('storage.corrupt.message'),
            detail: t('storage.corrupt.detailNoBackup'),
            actions: ['startEmpty', 'openFolder', 'quit']
          }
    case 'missing':
      return newestBackup
        ? {
            type: 'error',
            message: t('storage.missing.message'),
            detail: t('storage.missing.detailWithBackup', {
              date: formatDate(newestBackup.createdAt, locale)
            }),
            actions: ['restore', 'retry', 'openFolder', 'startEmpty', 'quit']
          }
        : {
            type: 'error',
            message: t('storage.missing.message'),
            detail: t('storage.missing.detailNoBackup'),
            actions: ['retry', 'openFolder', 'startEmpty', 'quit']
          }
    case 'newer-version':
      return {
        type: 'warning',
        message: t('storage.newerVersion.message'),
        detail: t('storage.newerVersion.detail'),
        actions: ['quit', 'openFolder']
      }
    case 'backup-failed':
      return {
        type: 'error',
        message: t('storage.backupFailed.message'),
        detail: t('storage.backupFailed.detail'),
        actions: ['retry', 'openFolder', 'quit']
      }
    case 'migration-failed':
      return {
        type: 'error',
        message: t('storage.migrationFailed.message'),
        detail: t('storage.migrationFailed.detail'),
        actions: ['openFolder', 'quit']
      }
    case 'unknown':
      return {
        type: 'error',
        message: t('storage.unknown.message'),
        detail: '',
        actions: ['retry', 'openFolder', 'quit']
      }
  }
}

function buttonLabel(action: Action, t: TFunction): string {
  switch (action) {
    case 'retry':
      return t('storage.button.retry')
    case 'openFolder':
      return t('storage.button.openFolder')
    case 'quit':
      return t('storage.button.quit')
    case 'restore':
      return t('storage.button.restore')
    case 'startEmpty':
      return t('storage.button.startEmpty')
  }
}

/** Código técnico del detalle; en `migration-failed`, con el tag de la migración. */
function technicalCode(failure: StorageFailure): string {
  return failure.migrationTag ? `${failure.code} (${failure.migrationTag})` : failure.code
}

/**
 * Bucle del diálogo de fallo (ADR 0013 D5). Devuelve el almacén listo si un
 * reintento, una restauración o "empezar de cero" van bien, o `quit` si la
 * usuaria sale. Nunca lanza por errores de la BD: los vuelve a mostrar.
 */
export function runStorageRecovery(deps: StorageRecoveryDeps): StorageRecoveryOutcome {
  const {
    userDataDir,
    locale,
    t,
    showMessageBox,
    openDataFolder,
    retry,
    logger = console,
    listBackups = listRecoveryBackups,
    restoreBackup = restoreBackupFile,
    moveDatabaseToDamaged = moveToDamaged
  } = deps
  const title = t('storage.title')
  let failure = deps.failure

  const safeListBackups = (): BackupInfo[] => {
    try {
      return listBackups(userDataDir)
    } catch (error) {
      logger.warn('db: no se pudieron listar las copias', safeErrorMessage(error))
      return []
    }
  }

  /** Ejecuta `startStorage` otra vez; devuelve el almacén si va bien. */
  const tryStart = (restored: boolean, startEmpty = false): StorageReady | null => {
    const result = retry({ restored, startEmpty })
    if (result.status === 'ready') return result
    failure = result.failure
    return null
  }

  /** Confirmar (y elegir) la copia que se restaura. Devuelve la elegida o null si cancela. */
  const chooseBackup = (backups: BackupInfo[]): BackupInfo | null => {
    let selected = backups[0]
    while (selected) {
      const buttons: string[] = [t('storage.button.restoreConfirm'), t('storage.button.cancel')]
      if (backups.length > 1) buttons.push(t('storage.button.chooseOther'))
      const response = showMessageBox({
        type: 'question',
        title,
        message: t('storage.restoreConfirm.message', {
          date: formatDate(selected.createdAt, locale)
        }),
        detail: t('storage.restoreConfirm.detail'),
        buttons,
        defaultId: 0,
        cancelId: 1,
        noLink: true
      })
      if (response === 0) return selected
      if (response !== 2) return null

      const choices = backups.slice(0, MAX_BACKUP_CHOICES)
      const picked = showMessageBox({
        type: 'question',
        title,
        message: t('storage.chooseBackup.message'),
        detail: '',
        buttons: [
          ...choices.map((backup) => formatDate(backup.createdAt, locale)),
          t('storage.button.cancel')
        ],
        defaultId: 0,
        cancelId: choices.length,
        noLink: true
      })
      // Cancelar en la lista vuelve a la confirmación con la copia de antes.
      selected = choices[picked] ?? selected
    }
    return null
  }

  /** `hasBackups`: sus copias se apartarán a `backups/previous/` (`startStorage`). */
  const confirmStartEmpty = (missing: boolean, hasBackups: boolean): boolean =>
    showMessageBox({
      type: 'question',
      title,
      message: t('storage.startEmptyConfirm.message'),
      detail: [
        missing
          ? t('storage.startEmptyConfirm.detailMissing')
          : t('storage.startEmptyConfirm.detail'),
        hasBackups ? t('storage.startEmptyConfirm.backupsKept') : ''
      ]
        .filter((part) => part !== '')
        .join(' '),
      buttons: [t('storage.button.startEmptyConfirm'), t('storage.button.cancel')],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    }) === 0

  for (;;) {
    const backups =
      failure.kind === 'corrupt' || failure.kind === 'missing' ? safeListBackups() : []
    const view = viewOf(failure, t, locale, backups[0])
    const detail = [view.detail, t('storage.code', { code: technicalCode(failure) })]
      .filter((part) => part !== '')
      .join('\n\n')
    const response = showMessageBox({
      type: view.type,
      title,
      message: view.message,
      detail,
      buttons: view.actions.map((action) => buttonLabel(action, t)),
      defaultId: 0,
      cancelId: view.actions.indexOf('quit'),
      noLink: true
    })
    const action = view.actions[response] ?? 'quit'
    logger.info?.('db: diálogo de fallo', { kind: failure.kind, action })

    switch (action) {
      case 'quit':
        return { status: 'quit' }
      case 'openFolder':
        openDataFolder()
        break
      case 'retry': {
        const storage = tryStart(false)
        if (storage) return { status: 'ready', storage }
        break
      }
      case 'restore': {
        const chosen = chooseBackup(backups)
        if (!chosen) break
        try {
          restoreBackup(userDataDir, chosen.path)
        } catch (error) {
          failure = classifyStorageError(error, 'open')
          logger.error('db: no se pudo restaurar la copia', {
            kind: failure.kind,
            code: failure.code,
            message: safeErrorMessage(error)
          })
          break
        }
        const storage = tryStart(true)
        if (storage) return { status: 'ready', storage }
        break
      }
      case 'startEmpty': {
        if (!confirmStartEmpty(failure.kind === 'missing', backups.length > 0)) break
        try {
          // Si falta sona.db, aparta los -wal/-shm sueltos que pueda haber.
          moveDatabaseToDamaged(userDataDir)
        } catch (error) {
          failure = classifyStorageError(error, 'open')
          logger.error('db: no se pudo apartar la base de datos dañada', {
            kind: failure.kind,
            code: failure.code,
            message: safeErrorMessage(error)
          })
          break
        }
        // Solo aquí se permite crear una BD vacía habiendo rastro de una anterior.
        const storage = tryStart(false, true)
        if (storage) return { status: 'ready', storage }
        break
      }
    }
  }
}
