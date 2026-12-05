/**
 * Arranque del almacenamiento (ADR 0013 D3). Se llama **antes de
 * `app.whenReady()`** y antes del idioma (ADR 0012 D3), porque `ui.locale` se
 * lee de la tabla `settings`. Todo síncrono:
 *
 * 1. Borra los `backups/*.partial` que hayan quedado.
 * 2. Abre `sona.db` y aplica los `PRAGMA` (un fichero que no es SQLite falla aquí).
 * 3. Lee el estado de las migraciones. Si la BD es de una versión más nueva,
 *    falla (`newer-version`) **sin tocar nada**.
 * 4. Si hay migraciones pendientes y la BD ya tenía alguna aplicada: espacio
 *    libre, `quick_check` y copia de seguridad (`backup.ts`).
 * 5. Aplica las pendientes (`migrator.ts`).
 * 6. Rota las copias (solo si se hizo una y la migración fue bien).
 * 7. Copia una vez `settings.json` a la tabla `settings` y devuelve el almacén.
 *
 * Si algo de 2–5 falla, cierra la conexión y devuelve un `StorageFailure`
 * (`failure.ts`); los ajustes pasan a memoria (con `settings.json` si existe)
 * **solo** para elegir el idioma del diálogo (ADR 0013 D6: no hay modo
 * degradado navegable).
 *
 * Sin Electron: recibe las rutas para poder testearlo.
 */
import { join } from 'node:path'
import { migrateLegacySettingsFile, readLegacySettingsFile } from '../settings/legacyFile'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import {
  createBackup,
  DATABASE_FILE_NAME,
  ensureFreeSpace,
  ensureNotCorrupt,
  readFreeSpace,
  removePartialBackups,
  rotateBackups,
  type CreateBackupOptions,
  type FreeSpaceReader
} from './backup'
import { openDatabase, type DatabaseConnection, type OpenDatabaseOptions } from './client'
import {
  classifyStorageError,
  FAILURE_CODES,
  safeErrorMessage,
  StorageFailureError,
  type StorageFailure,
  type StoragePhase
} from './failure'
import { applyMigrations, readMigrationState } from './migrator'
import { createSqliteSettingsStore, insertMissingSettings } from './repositories/settings'

export { DATABASE_FILE_NAME } from './backup'
export const LEGACY_SETTINGS_FILE_NAME = 'settings.json'

export interface StorageLogger {
  info?: (message: string, ...extra: unknown[]) => void
  warn: (message: string, ...extra: unknown[]) => void
  error: (message: string, ...extra: unknown[]) => void
}

/** Piezas sustituibles en los tests. */
export interface StorageStartupDeps {
  openDatabase: (options: OpenDatabaseOptions) => DatabaseConnection
  createBackup: (options: CreateBackupOptions) => string
  readFreeSpace: FreeSpaceReader
  now: () => Date
}

export interface StorageStartupOptions {
  /** `app.getPath('userData')`. */
  userDataDir: string
  /** Carpeta de las migraciones (`out/main/migrations` en la app). */
  migrationsFolder: string
  /** Versión de la app (va en el nombre de las copias). */
  appVersion: string
  /**
   * `true` justo después de restaurar una copia: si hay que migrarla, no se
   * hace otra copia ni se rota ninguna (lo que se migra ya es una copia; ADR
   * 0013 D1).
   */
  restored?: boolean
  logger?: StorageLogger
  deps?: Partial<StorageStartupDeps>
}

interface StorageBase {
  readonly settings: SettingsStore
  /** Cierra la BD (al salir de la app). Se puede llamar más de una vez. */
  close(): void
}

export interface StorageReady extends StorageBase {
  readonly status: 'ready'
  readonly database: DatabaseConnection
  /** Ruta de la copia hecha en este arranque, si se hizo. */
  readonly backupPath: string | null
}

export interface StorageFailed extends StorageBase {
  readonly status: 'failed'
  readonly failure: StorageFailure
}

export type StorageRuntime = StorageReady | StorageFailed

const DEFAULT_DEPS: StorageStartupDeps = {
  openDatabase,
  createBackup,
  readFreeSpace,
  now: () => new Date()
}

function errorCode(error: unknown): string {
  const code = (error as NodeJS.ErrnoException | null)?.code
  return typeof code === 'string' ? code : error instanceof Error ? error.name : 'UNKNOWN'
}

export function startStorage({
  userDataDir,
  migrationsFolder,
  appVersion,
  restored = false,
  logger = console,
  deps: overrides = {}
}: StorageStartupOptions): StorageRuntime {
  const deps = { ...DEFAULT_DEPS, ...overrides }
  const legacyPath = join(userDataDir, LEGACY_SETTINGS_FILE_NAME)

  // 1. Restos de una copia a medias. No impide arrancar.
  try {
    removePartialBackups(userDataDir)
  } catch (error) {
    logger.warn('db: no se pudieron borrar copias a medias', errorCode(error))
  }

  let phase: StoragePhase = 'open'
  let database: DatabaseConnection | null = null
  let backupPath: string | null = null
  try {
    // 2. Abrir y PRAGMA.
    database = deps.openDatabase({ filePath: join(userDataDir, DATABASE_FILE_NAME) })
    const { sqlite } = database

    // 3. Estado de las migraciones.
    const state = readMigrationState(sqlite, migrationsFolder)
    if (state.newerThanApp) {
      throw new StorageFailureError(
        { kind: 'newer-version', code: FAILURE_CODES.newerVersion },
        'La BD es de una versión más nueva de Sona'
      )
    }

    if (state.pending.length > 0) {
      // 4. Copia antes de migrar (solo si hay algo que guardar).
      if (state.lastAppliedMillis !== null && !restored) {
        phase = 'check'
        const space = ensureFreeSpace(userDataDir, deps.readFreeSpace)
        if (!space.measured) logger.warn('db: no se pudo medir el espacio libre del disco')
        ensureNotCorrupt(sqlite)
        phase = 'backup'
        backupPath = deps.createBackup({
          sqlite,
          userDataDir,
          appVersion,
          migrationTag: state.lastAppliedTag ?? 'unknown',
          now: deps.now()
        })
        logger.info?.('db: copia de seguridad hecha antes de migrar')
      }

      // 5. Migrar.
      phase = 'migrate'
      applyMigrations(sqlite, state.pending)
      logger.info?.(
        'db: migraciones aplicadas',
        state.pending.map((migration) => migration.tag)
      )
    }
  } catch (error) {
    database?.close()
    const failure = classifyStorageError(error, phase)
    // Sin la ruta (lleva el nombre de usuario de Windows) ni datos.
    logger.error('db: la base de datos no está disponible', {
      kind: failure.kind,
      code: failure.code,
      phase,
      ...(failure.migrationTag ? { migrationTag: failure.migrationTag } : {}),
      message: safeErrorMessage(error)
    })
    return {
      status: 'failed',
      failure,
      settings: fallbackSettings(legacyPath, logger),
      close: () => {}
    }
  }

  // 6. Rotar copias, solo si se hizo una en este arranque y la migración fue
  // bien. Si falla, no se pierde nada: se queda alguna copia de más.
  if (backupPath) {
    try {
      rotateBackups(userDataDir)
    } catch (error) {
      logger.warn('db: no se pudieron borrar copias antiguas', errorCode(error))
    }
  }

  // 7. Ajustes anteriores a la BD.
  const connection = database
  migrateLegacySettingsFile({
    filePath: legacyPath,
    insertMissing: (values) => {
      insertMissingSettings(connection.db, values)
    },
    logger
  })

  return {
    status: 'ready',
    database: connection,
    backupPath,
    settings: createSqliteSettingsStore(connection.db),
    close: () => connection.close()
  }
}

/** Ajustes en memoria (con `settings.json` si existe), solo para el idioma del diálogo. */
function fallbackSettings(legacyPath: string, logger: StorageLogger): SettingsStore {
  try {
    const read = readLegacySettingsFile(legacyPath)
    return createMemorySettingsStore(read.status === 'ok' ? read.values : {})
  } catch (error) {
    logger.warn('settings: no se pudo leer settings.json', errorCode(error))
    return createMemorySettingsStore()
  }
}
