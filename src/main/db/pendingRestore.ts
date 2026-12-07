/**
 * Restaurar una copia pedida desde Ajustes (ADR 0017 D3, opción 2A).
 *
 * - Al pedirlo, el handler `backups:restore` valida la copia y deja el
 *   marcador `userData/sona.db.restore-pending` (`writeRestoreMarker`); luego
 *   Sona se reinicia (`app.relaunch()` + `app.quit()`).
 * - En el siguiente arranque, `startStorage` llama a `applyPendingRestore`
 *   (paso 0) **antes de abrir la BD**: sin conexión, sin renderer y sin
 *   servicios que la tengan abierta. Copia la BD actual a `backups/previous/`
 *   y sustituye `sona.db` por la copia elegida.
 *
 * El marcador se borra **antes de nada**: se intenta una sola vez, nunca hay
 * un bucle de reinicios. En ningún punto queda solo una BD sin copia validada.
 *
 * Sin Electron: recibe rutas, para poder testearlo.
 */
import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  createBackup as createBackupFile,
  databasePath,
  ensureFreeSpace,
  previousDir,
  readFreeSpace as readFreeSpaceOfDisk,
  requiredRestoreBytes,
  type CreateBackupOptions,
  type FreeSpaceReader
} from './backup'
import { resolveBackupId, UNKNOWN_TAG, validateBackupFile } from './backupCatalog'
import {
  openDatabase as openDatabaseFile,
  openReadonlyDatabase,
  type DatabaseConnection,
  type OpenDatabaseOptions,
  type RawConnection
} from './client'
import { FAILURE_CODES, safeErrorMessage, StorageFailureError } from './failure'
import { readBackupMigrationState } from './migrator'

export const RESTORE_MARKER_FILE_NAME = 'sona.db.restore-pending'
export const RESTORE_MARKER_VERSION = 1
const TMP_SUFFIX = '.tmp'
const RESTORING_SUFFIX = '.restoring'

/** Contenido del marcador (JSON). */
export interface RestoreMarker {
  version: typeof RESTORE_MARKER_VERSION
  /** Id opaco de la copia (`'<kind>/<fileName>'`, ADR 0017 D4). */
  id: string
  /** ISO 8601. */
  requestedAt: string
}

/** Resultado del paso 0 del arranque. Lo muestra un diálogo nativo (`restoreDialog.ts`). */
export type PendingRestoreResult =
  { status: 'restored'; backupCreatedAt: Date } | { status: 'failed'; code: string }

/** Códigos propios de un fallo al aplicar la restauración (además de los de `fs` y SQLite). */
export const PENDING_RESTORE_CODES = {
  invalidMarker: 'INVALID_MARKER',
  notFound: 'NOT_FOUND',
  backupInvalid: 'BACKUP_INVALID',
  backupNewerVersion: 'BACKUP_NEWER_VERSION',
  diskSpace: FAILURE_CODES.diskSpace
} as const

export function restoreMarkerPath(userDataDir: string): string {
  return join(userDataDir, RESTORE_MARKER_FILE_NAME)
}

/**
 * Escribe el marcador de forma atómica (a `….tmp` y `renameSync`). Lanza el
 * error de `fs` si no puede (el handler lo devuelve como `FILE_ACCESS_DENIED`).
 */
export function writeRestoreMarker(userDataDir: string, id: string, now = new Date()): void {
  const path = restoreMarkerPath(userDataDir)
  const tmp = `${path}${TMP_SUFFIX}`
  const marker: RestoreMarker = {
    version: RESTORE_MARKER_VERSION,
    id,
    requestedAt: now.toISOString()
  }
  try {
    writeFileSync(tmp, JSON.stringify(marker), 'utf8')
    renameSync(tmp, path)
  } catch (error) {
    rmSync(tmp, { force: true })
    throw error
  }
}

/** Interpreta el marcador, o null si no es válido (JSON roto o versión desconocida). */
export function parseRestoreMarker(text: string): RestoreMarker | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { version, id, requestedAt } = value as Record<string, unknown>
  if (version !== RESTORE_MARKER_VERSION) return null
  if (typeof id !== 'string' || id === '' || id.length > 200) return null
  if (typeof requestedAt !== 'string') return null
  return { version, id, requestedAt }
}

/**
 * Borra los restos de un cierre a medias: `sona.db.restoring` y el `.tmp` del
 * marcador. No impide arrancar: quien llama registra el error si lo hay.
 */
export function removeRestoreLeftovers(userDataDir: string): void {
  rmSync(`${databasePath(userDataDir)}${RESTORING_SUFFIX}`, { force: true })
  rmSync(`${restoreMarkerPath(userDataDir)}${TMP_SUFFIX}`, { force: true })
}

/** Operaciones de ficheros sustituibles en los tests (fallos a mitad). */
export interface RestoreFileOps {
  copyFile: (from: string, to: string) => void
  rename: (from: string, to: string) => void
  remove: (path: string) => void
}

const REAL_FILE_OPS: RestoreFileOps = {
  copyFile: (from, to) => {
    copyFileSync(from, to)
  },
  rename: (from, to) => {
    renameSync(from, to)
  },
  remove: (path) => {
    rmSync(path, { force: true })
  }
}

export interface PendingRestoreLogger {
  info?: (message: string, ...extra: unknown[]) => void
  warn: (message: string, ...extra: unknown[]) => void
}

export interface ApplyPendingRestoreOptions {
  userDataDir: string
  migrationsFolder: string
  /** Versión de la app (va en el nombre de la copia de la BD actual). */
  appVersion: string
  now: Date
  logger: PendingRestoreLogger
  // Para los tests.
  openDatabase?: (options: OpenDatabaseOptions) => DatabaseConnection
  createBackup?: (options: CreateBackupOptions) => string
  readFreeSpace?: FreeSpaceReader
  openReadonly?: (filePath: string) => RawConnection
  fileOps?: Partial<RestoreFileOps>
}

/** Fallo con un código ya decidido (los de `PENDING_RESTORE_CODES`). */
class RestoreAbort extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' && code !== ''
    ? code
    : error instanceof Error
      ? error.name
      : 'UNKNOWN'
}

/**
 * Paso 0 de `startStorage` (ADR 0017 D3, "Al arrancar"). **Sin conexión
 * abierta a `sona.db`.** Devuelve null si no hay restauración pendiente; si
 * no, el resultado. Nunca lanza.
 */
export function applyPendingRestore(
  options: ApplyPendingRestoreOptions
): PendingRestoreResult | null {
  const { userDataDir, logger } = options
  const markerPath = restoreMarkerPath(userDataDir)
  if (!existsSync(markerPath)) return null

  // 1. Leer y borrar el marcador antes de nada: una sola oportunidad.
  let text: string | null = null
  let readError: unknown = null
  try {
    text = readFileSync(markerPath, 'utf8')
  } catch (error) {
    readError = error
  }
  try {
    rmSync(markerPath, { force: true })
  } catch (error) {
    return fail(logger, error, 'db: no se pudo borrar el marcador de restauración; no se restaura')
  }
  if (readError !== null || text === null) {
    return fail(logger, readError, 'db: no se pudo leer el marcador de restauración')
  }

  try {
    const result = restoreFromMarker(text, options)
    logger.info?.('db: copia restaurada', { kind: result.kind })
    return { status: 'restored', backupCreatedAt: result.createdAt }
  } catch (error) {
    return fail(logger, error, 'db: no se pudo restaurar la copia pedida')
  }
}

function fail(logger: PendingRestoreLogger, error: unknown, message: string): PendingRestoreResult {
  const code = error instanceof RestoreAbort ? error.code : errorCode(error)
  // Sin rutas ni el id (lleva el nombre del fichero): solo el código.
  logger.warn(message, {
    code,
    ...(error instanceof RestoreAbort ? {} : { message: safeErrorMessage(error) })
  })
  return { status: 'failed', code }
}

function restoreFromMarker(
  text: string,
  {
    userDataDir,
    migrationsFolder,
    appVersion,
    now,
    openDatabase = openDatabaseFile,
    createBackup = createBackupFile,
    readFreeSpace = readFreeSpaceOfDisk,
    openReadonly = openReadonlyDatabase,
    fileOps
  }: ApplyPendingRestoreOptions
): { createdAt: Date; kind: string } {
  const ops: RestoreFileOps = { ...REAL_FILE_OPS, ...fileOps }

  // 2. Marcador legible y de una versión conocida.
  const marker = parseRestoreMarker(text)
  if (!marker) throw new RestoreAbort(PENDING_RESTORE_CODES.invalidMarker)

  // 3. Resolver el id (D4) y volver a validar la copia (ha podido cambiar).
  const backup = resolveBackupId(userDataDir, marker.id)
  if (!backup) throw new RestoreAbort(PENDING_RESTORE_CODES.notFound)
  const validation = validateBackupFile(backup.path, migrationsFolder, openReadonly)
  if (validation === 'invalid') throw new RestoreAbort(PENDING_RESTORE_CODES.backupInvalid)
  if (validation === 'newer-version') {
    throw new RestoreAbort(PENDING_RESTORE_CODES.backupNewerVersion)
  }
  try {
    ensureFreeSpace(userDataDir, readFreeSpace, requiredRestoreBytes(userDataDir, backup.sizeBytes))
  } catch (error) {
    if (error instanceof StorageFailureError) {
      throw new RestoreAbort(PENDING_RESTORE_CODES.diskSpace)
    }
    throw error
  }

  // 4. Copia validada de la BD actual en backups/previous/ (lee a través del
  // WAL: guarda hasta el último cambio). Si falla, no se toca nada.
  const target = databasePath(userDataDir)
  if (existsSync(target)) {
    const current = openDatabase({ filePath: target })
    try {
      const state = readBackupMigrationState(current.sqlite, migrationsFolder)
      createBackup({
        sqlite: current.sqlite,
        userDataDir,
        appVersion,
        migrationTag: state.lastAppliedTag ?? UNKNOWN_TAG,
        dir: previousDir(userDataDir),
        now
      })
    } finally {
      current.close()
    }
  }

  // 5. La copia elegida, a sona.db.restoring.
  const restoring = `${target}${RESTORING_SUFFIX}`
  try {
    ops.remove(restoring)
    ops.copyFile(backup.path, restoring)
    // 6. Primero el WAL y el SHM (un WAL viejo junto a otra BD es peligroso;
    // su contenido ya está en la copia del paso 4) y luego la sustitución,
    // atómica en Windows.
    ops.remove(`${target}-wal`)
    ops.remove(`${target}-shm`)
    ops.rename(restoring, target)
  } catch (error) {
    try {
      ops.remove(restoring)
    } catch {
      // El siguiente arranque lo borra (`removeRestoreLeftovers`).
    }
    throw error
  }
  return { createdAt: backup.createdAt, kind: backup.kind }
}
