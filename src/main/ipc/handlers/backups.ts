/**
 * Handlers del dominio `backups` (SONA-41, ADR 0017 D3–D5). La entrada ya
 * llega validada por `dispatch`.
 *
 * - Nunca reciben ni devuelven rutas: cada copia tiene un id opaco que se
 *   resuelve por igualdad con la lista recién leída (`resolveBackupId`).
 * - Ningún mensaje de error lleva rutas: llegan al renderer.
 *
 * Dependencias inyectadas (`restartApp`, `openPath`…) para testearlos sin
 * Electron.
 */
import { mkdirSync } from 'node:fs'
import {
  backupsDir,
  ensureFreeSpace,
  readFreeSpace as readFreeSpaceOfDisk,
  requiredRestoreBytes,
  type FreeSpaceReader
} from '../../db/backup'
import {
  appMigrationTags,
  listCatalog,
  resolveBackupId,
  toBackupEntry,
  validateBackupFile
} from '../../db/backupCatalog'
import type { RawConnection } from '../../db/client'
import { StorageFailureError } from '../../db/failure'
import { writeRestoreMarker } from '../../db/pendingRestore'
import type { IpcHandlers } from '../dispatch'
import { AppError } from '../errors'

export interface BackupsHandlersDeps {
  /** `app.getPath('userData')`. */
  userDataDir: string
  /** Carpeta de las migraciones de la app (`out/main/migrations`). */
  migrationsFolder: string
  /** `app.relaunch(); app.quit()`. Se llama después de responder. */
  restartApp: () => void
  /** `shell.openPath`: `''` si va bien o el texto del error. */
  openPath: (path: string) => Promise<string>
  // Para los tests.
  readFreeSpace?: FreeSpaceReader
  openReadonly?: (filePath: string) => RawConnection
  now?: () => Date
  /** Programa el reinicio tras responder (por defecto `setImmediate`). */
  schedule?: (task: () => void) => void
}

function fileAccessDenied(message: string): AppError<'FILE_ACCESS_DENIED'> {
  return new AppError('FILE_ACCESS_DENIED', message)
}

/** Ejecuta `action`; un error de `fs` (o cualquiera) se devuelve como `FILE_ACCESS_DENIED`. */
function withFileAccess<T>(action: () => T, message: string): T {
  try {
    return action()
  } catch (error) {
    if (error instanceof AppError) throw error
    throw fileAccessDenied(message)
  }
}

export function createBackupsHandlers(
  deps: BackupsHandlersDeps
): Pick<IpcHandlers, 'backups:list' | 'backups:restore' | 'backups:openFolder'> {
  const {
    userDataDir,
    migrationsFolder,
    restartApp,
    openPath,
    readFreeSpace = readFreeSpaceOfDisk,
    openReadonly,
    now = () => new Date(),
    schedule = (task) => {
      setImmediate(task)
    }
  } = deps
  let restarting = false

  return {
    'backups:list': () => {
      const tags = appMigrationTags(migrationsFolder)
      const backups = withFileAccess(
        () => listCatalog(userDataDir),
        'No se pudo leer la carpeta de copias'
      )
      return { backups: backups.map((backup) => toBackupEntry(backup, tags)) }
    },

    'backups:restore': ({ id }) => {
      // Ya se aceptó una restauración en esta sesión (marcador escrito y
      // reinicio programado): no se acepta otra.
      if (restarting) {
        throw new AppError('RESTORE_ALREADY_PENDING', 'Ya hay una restauración pendiente')
      }

      // 1. Solo ids de la lista recién leída (D4).
      const backup = withFileAccess(
        () => resolveBackupId(userDataDir, id),
        'No se pudo leer la carpeta de copias'
      )
      if (!backup) throw new AppError('NOT_FOUND', 'Copia no encontrada')

      // 2. Validación en solo lectura.
      const validation = validateBackupFile(backup.path, migrationsFolder, openReadonly)
      if (validation === 'invalid') {
        throw new AppError('BACKUP_INVALID', 'La copia no es una base de datos válida')
      }
      if (validation === 'newer-version') {
        throw new AppError('BACKUP_NEWER_VERSION', 'La copia es de una versión más nueva')
      }

      // 3. Espacio para la copia de la BD actual y la elegida.
      try {
        ensureFreeSpace(
          userDataDir,
          readFreeSpace,
          requiredRestoreBytes(userDataDir, backup.sizeBytes)
        )
      } catch (error) {
        if (error instanceof StorageFailureError && error.failure.kind === 'disk-full') {
          throw new AppError('DISK_FULL', 'No hay espacio libre suficiente', {
            requiredMb: error.failure.requiredMb ?? 0
          })
        }
        throw error
      }

      // 4. Marcador atómico; la sustitución se hace en el siguiente arranque.
      withFileAccess(() => {
        writeRestoreMarker(userDataDir, backup.id, now())
      }, 'No se pudo guardar la restauración pendiente')

      // 5. Reiniciar después de responder.
      restarting = true
      schedule(restartApp)
      return { restarting: true }
    },

    'backups:openFolder': async () => {
      const dir = backupsDir(userDataDir)
      try {
        mkdirSync(dir, { recursive: true })
      } catch {
        throw new AppError('OPEN_FOLDER_FAILED', 'No se pudo crear la carpeta de copias')
      }
      let problem: string
      try {
        problem = await openPath(dir)
      } catch {
        problem = 'error'
      }
      // Sin el texto del sistema: puede llevar la ruta.
      if (problem !== '') {
        throw new AppError('OPEN_FOLDER_FAILED', 'No se pudo abrir la carpeta de copias')
      }
      return null
    }
  }
}
