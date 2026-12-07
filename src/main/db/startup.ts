/**
 * Arranque del almacenamiento (ADR 0013 D3). Se llama **antes de
 * `app.whenReady()`** y antes del idioma (ADR 0012 D3), porque `ui.locale` se
 * lee de la tabla `settings`. Todo síncrono:
 *
 * 1. Borra los `.partial` de `backups/`, `periodic/` y `previous/` que hayan
 *    quedado, y los restos de una restauración a medias (`sona.db.restoring`).
 * 0. (ADR 0017 D3) Si hay una restauración pendiente (marcador
 *    `sona.db.restore-pending`, pedida desde Ajustes), la aplica sin conexión
 *    abierta: copia la BD actual a `backups/previous/` y pone la elegida en su
 *    lugar. Si va bien, el resto del arranque sigue como `restored`.
 * 2. Si falta `sona.db` pero hay rastro de que existió (marcador, copias,
 *    `damaged/`, `previous/`), falla (`missing`) **sin crear** una BD vacía,
 *    salvo que la usuaria haya elegido "Empezar con una base de datos vacía"
 *    (`startEmpty`).
 *    En ese caso, antes de crearla aparta las copias de la anterior a
 *    `backups/previous/` (que la rotación no toca); si no puede, falla sin
 *    crearla.
 *    Abre `sona.db`, aplica los `PRAGMA` (un fichero que no es SQLite falla
 *    aquí) y comprueba que las claves foráneas están activas.
 * 3. Lee el estado de las migraciones. Si la BD es de una versión más nueva,
 *    falla (`newer-version`) **sin tocar nada**.
 * 4. Si hay migraciones pendientes y la BD ya tenía alguna aplicada: espacio
 *    libre, `quick_check` y copia de seguridad (`backup.ts`).
 * 5. Aplica las pendientes (`migrator.ts`). Si se confirmaron pero las FK no
 *    vuelven a quedar activas, la BD ya está migrada: cierra y reabre la
 *    conexión (que las activa) en vez de darlo por migración fallida.
 * 6. Rota las copias (solo si se hizo una y la migración fue bien).
 * 6b. (ADR 0017 D1) Copia periódica si toca (cada 7 días) y rotación de las
 *    periódicas. Nunca hace fallar el arranque. No se hace con una BD creada
 *    en este arranque, con `startEmpty` ni con `restored`.
 * 7. Copia una vez `settings.json` a la tabla `settings`, escribe el marcador
 *    de BD creada (si falta) y devuelve el almacén.
 *
 * Si algo de 2–5 falla, cierra la conexión y devuelve un `StorageFailure`
 * (`failure.ts`); los ajustes pasan a memoria (con `settings.json` si existe)
 * **solo** para elegir el idioma del diálogo (ADR 0013 D6: no hay modo
 * degradado navegable).
 *
 * Sin Electron: recibe las rutas para poder testearlo.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { migrateLegacySettingsFile, readLegacySettingsFile } from '../settings/legacyFile'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import {
  createBackup,
  DATABASE_FILE_NAME,
  ensureFreeSpace,
  ensureNotCorrupt,
  hasPreviousDatabaseTraces,
  markDatabaseCreated,
  moveBackupsToPrevious,
  readFreeSpace,
  removePartialBackups,
  rotateBackups,
  type CreateBackupOptions,
  type FreeSpaceReader
} from './backup'
import {
  openDatabase,
  type DatabaseConnection,
  type OpenDatabaseOptions,
  type RawSqlite
} from './client'
import {
  classifyStorageError,
  FAILURE_CODES,
  safeErrorMessage,
  StorageFailureError,
  type StorageFailure,
  type StoragePhase
} from './failure'
import { applyMigrations, ForeignKeysNotRestoredError, readMigrationState } from './migrator'
import {
  applyPendingRestore,
  removeRestoreLeftovers,
  type ApplyPendingRestoreOptions,
  type PendingRestoreResult
} from './pendingRestore'
import { runPeriodicBackup, type PeriodicBackupOptions } from './periodicBackup'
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
  moveBackupsToPrevious: (userDataDir: string) => string[]
  applyPendingRestore: (options: ApplyPendingRestoreOptions) => PendingRestoreResult | null
  runPeriodicBackup: (options: PeriodicBackupOptions) => string | null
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
  /**
   * `true` cuando la usuaria eligió "Empezar con una base de datos vacía": se
   * crea `sona.db` aunque haya rastro de una anterior, apartando antes sus
   * copias a `backups/previous/`. Sin él, solo se crea en el primer arranque
   * de verdad (sin rastro).
   */
  startEmpty?: boolean
  logger?: StorageLogger
  deps?: Partial<StorageStartupDeps>
}

interface StorageBase {
  readonly settings: SettingsStore
  /**
   * Resultado de la restauración pedida desde Ajustes que se ha intentado en
   * este arranque (ADR 0017 D3), o null si no había ninguna. `index.ts` lo
   * muestra en un diálogo nativo antes de abrir la ventana.
   */
  readonly pendingRestore: PendingRestoreResult | null
  /** Cierra la BD (al salir de la app). Se puede llamar más de una vez. */
  close(): void
}

export interface StorageReady extends StorageBase {
  readonly status: 'ready'
  readonly database: DatabaseConnection
  /** Ruta de la copia de migración hecha en este arranque, si se hizo. */
  readonly backupPath: string | null
  /** Ruta de la copia periódica hecha en este arranque, si se hizo (ADR 0017 D1). */
  readonly periodicBackupPath: string | null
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
  moveBackupsToPrevious,
  applyPendingRestore,
  runPeriodicBackup,
  now: () => new Date()
}

/** Lanza `unknown` (`FOREIGN_KEYS_OFF`) si la conexión no tiene las FK activas. */
function ensureForeignKeysOn(sqlite: RawSqlite): void {
  const row = sqlite.prepare('PRAGMA foreign_keys').get() as { foreign_keys?: number } | undefined
  if (row?.foreign_keys !== 1) {
    throw new StorageFailureError(
      { kind: 'unknown', code: FAILURE_CODES.foreignKeysOff },
      'La conexión no tiene las claves foráneas activas'
    )
  }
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
  startEmpty = false,
  logger = console,
  deps: overrides = {}
}: StorageStartupOptions): StorageRuntime {
  const deps = { ...DEFAULT_DEPS, ...overrides }
  const legacyPath = join(userDataDir, LEGACY_SETTINGS_FILE_NAME)
  const databaseFile = join(userDataDir, DATABASE_FILE_NAME)

  // 1. Restos de una copia o una restauración a medias. No impide arrancar.
  try {
    removePartialBackups(userDataDir)
  } catch (error) {
    logger.warn('db: no se pudieron borrar copias a medias', errorCode(error))
  }
  try {
    removeRestoreLeftovers(userDataDir)
  } catch (error) {
    logger.warn('db: no se pudieron borrar restos de una restauración', errorCode(error))
  }

  // 0. Restauración pendiente (ADR 0017 D3), sin conexión abierta. Nunca lanza.
  let pendingRestore: PendingRestoreResult | null
  try {
    pendingRestore = deps.applyPendingRestore({
      userDataDir,
      migrationsFolder,
      appVersion,
      now: deps.now(),
      logger,
      openDatabase: deps.openDatabase,
      createBackup: deps.createBackup,
      readFreeSpace: deps.readFreeSpace
    })
  } catch (error) {
    pendingRestore = { status: 'failed', code: errorCode(error) }
  }
  const isRestored = restored || pendingRestore?.status === 'restored'

  let phase: StoragePhase = 'open'
  let database: DatabaseConnection | null = null
  let backupPath: string | null = null
  /** ¿Tenía la BD alguna migración antes de este arranque? (si no, es nueva: nada que copiar). */
  let hadMigrations: boolean
  /** tag de la última migración aplicada tras migrar (para la copia periódica). */
  let currentTag: string
  try {
    // 2. No crear una BD vacía por error; abrir, PRAGMA y FK activas.
    if (!existsSync(databaseFile)) {
      if (!startEmpty && hasPreviousDatabaseTraces(userDataDir)) {
        throw new StorageFailureError(
          { kind: 'missing', code: FAILURE_CODES.databaseMissing },
          'Falta sona.db y hay rastro de una anterior'
        )
      }
      // Empezar de cero: las copias de la BD anterior, fuera del alcance de la
      // rotación. Si no se pueden apartar, se falla sin crear la BD vacía.
      if (startEmpty) {
        const moved = deps.moveBackupsToPrevious(userDataDir)
        if (moved.length > 0) {
          logger.info?.('db: copias de la base de datos anterior apartadas', moved.length)
        }
      }
    }
    database = deps.openDatabase({ filePath: databaseFile })
    const { sqlite } = database
    ensureForeignKeysOn(sqlite)

    // 3. Estado de las migraciones.
    const state = readMigrationState(sqlite, migrationsFolder)
    if (state.newerThanApp) {
      throw new StorageFailureError(
        { kind: 'newer-version', code: FAILURE_CODES.newerVersion },
        'La BD es de una versión más nueva de Sona'
      )
    }
    hadMigrations = state.lastAppliedMillis !== null
    currentTag = state.pending.at(-1)?.tag ?? state.lastAppliedTag ?? 'unknown'

    if (state.pending.length > 0) {
      // 4. Copia antes de migrar (solo si hay algo que guardar).
      if (state.lastAppliedMillis !== null && !isRestored) {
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
      try {
        applyMigrations(sqlite, state.pending)
      } catch (error) {
        if (!(error instanceof ForeignKeysNotRestoredError)) throw error
        // La BD ya está migrada (COMMIT hecho): no es una migración deshecha.
        // Una conexión nueva vuelve a activar las FK; si tampoco, `unknown`
        // con Reintentar (y la migración no se repite: ya no está pendiente).
        logger.warn(
          'db: migraciones aplicadas, pero las claves foráneas no se reactivaron; se reabre la conexión',
          safeErrorMessage(error.cause)
        )
        phase = 'open'
        database.close()
        database = deps.openDatabase({ filePath: databaseFile })
        ensureForeignKeysOn(database.sqlite)
      }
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
      pendingRestore,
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

  const connection = database

  // 6b. Copia periódica (ADR 0017 D1). Nunca hace fallar el arranque.
  let periodicBackupPath: string | null = null
  if (hadMigrations && !startEmpty && !isRestored) {
    periodicBackupPath = deps.runPeriodicBackup({
      sqlite: connection.sqlite,
      userDataDir,
      appVersion,
      migrationTag: currentTag,
      now: deps.now(),
      logger,
      createBackup: deps.createBackup,
      readFreeSpace: deps.readFreeSpace
    })
  }

  // 7. Ajustes anteriores a la BD.
  migrateLegacySettingsFile({
    filePath: legacyPath,
    insertMissing: (values) => {
      insertMissingSettings(connection.db, values)
    },
    logger
  })

  // Marcador de "aquí hubo una BD" (paso 2 de los siguientes arranques).
  try {
    markDatabaseCreated(userDataDir)
  } catch (error) {
    logger.warn('db: no se pudo escribir el marcador de la base de datos', errorCode(error))
  }

  return {
    status: 'ready',
    database: connection,
    backupPath,
    periodicBackupPath,
    pendingRestore,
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
