/**
 * Copias periódicas (ADR 0017 D1): una cada 7 días, al arrancar, en
 * `backups/periodic/`, con el mismo nombre que las de migración, y se
 * conservan las 3 más recientes de ese tipo.
 *
 * Se hace de forma síncrona en `startStorage` (paso 6b), después de migrar y
 * antes de que nadie escriba. **Nunca** hace fallar el arranque: cualquier
 * problema se registra y se sigue.
 *
 * Sin Electron: recibe rutas y `RawSqlite`, para poder testearlo.
 */
import {
  createBackup as createBackupFile,
  ensureFreeSpace,
  ensureNotCorrupt,
  listPeriodicBackups,
  periodicDir,
  readFreeSpace as readFreeSpaceOfDisk,
  rotatePeriodicBackups,
  type CreateBackupOptions,
  type FreeSpaceReader
} from './backup'
import type { RawSqlite } from './client'
import { safeErrorMessage, StorageFailureError } from './failure'

const DAY_MS = 24 * 60 * 60 * 1000
/** Cada cuánto se hace una copia periódica (respuesta 1 de la autora, ADR 0017). */
export const PERIODIC_BACKUP_INTERVAL_MS = 7 * DAY_MS
/** Una copia con fecha más allá de esto en el futuro indica que el reloj cambió. */
export const PERIODIC_BACKUP_FUTURE_TOLERANCE_MS = DAY_MS

/**
 * ¿Toca hacer una copia periódica? Sí si no hay ninguna, si la más reciente
 * tiene 7 días o más, o si su fecha está más de 1 día en el futuro (reloj del
 * PC cambiado: si no, no se volvería a copiar nunca).
 */
export function isPeriodicBackupDue(latest: Date | null, now: Date): boolean {
  if (!latest) return true
  const age = now.getTime() - latest.getTime()
  return age >= PERIODIC_BACKUP_INTERVAL_MS || age < -PERIODIC_BACKUP_FUTURE_TOLERANCE_MS
}

export interface PeriodicBackupLogger {
  info?: (message: string, ...extra: unknown[]) => void
  warn: (message: string, ...extra: unknown[]) => void
  error: (message: string, ...extra: unknown[]) => void
}

export interface PeriodicBackupOptions {
  /** Conexión abierta a `sona.db`, ya migrada y **fuera** de cualquier transacción. */
  sqlite: RawSqlite
  userDataDir: string
  appVersion: string
  /** tag de la última migración aplicada (tras migrar en este arranque). */
  migrationTag: string
  now: Date
  logger: PeriodicBackupLogger
  // Para los tests.
  createBackup?: (options: CreateBackupOptions) => string
  readFreeSpace?: FreeSpaceReader
  /** Reloj para medir la duración (por defecto `performance.now`). */
  clock?: () => number
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : error instanceof Error ? error.name : 'UNKNOWN'
}

/**
 * Hace la copia periódica si toca (D1, pasos 1–5). Devuelve la ruta de la
 * copia hecha o null si no tocaba o no se pudo. Nunca lanza.
 */
export function runPeriodicBackup({
  sqlite,
  userDataDir,
  appVersion,
  migrationTag,
  now,
  logger,
  createBackup = createBackupFile,
  readFreeSpace = readFreeSpaceOfDisk,
  clock = () => performance.now()
}: PeriodicBackupOptions): string | null {
  try {
    const latest = listPeriodicBackups(userDataDir)[0]?.createdAt ?? null
    if (!isPeriodicBackupDue(latest, now)) return null

    const started = clock()
    // 1. Espacio libre (misma fórmula que antes de migrar).
    try {
      const space = ensureFreeSpace(userDataDir, readFreeSpace)
      if (!space.measured) logger.warn('db: no se pudo medir el espacio libre del disco')
    } catch (error) {
      if (error instanceof StorageFailureError && error.failure.kind === 'disk-full') {
        logger.warn('db: no hay espacio para la copia periódica; se salta', {
          requiredMb: error.failure.requiredMb
        })
        return null
      }
      throw error
    }

    // 2. Una BD dañada no se copia ni empuja fuera a las copias buenas.
    try {
      ensureNotCorrupt(sqlite)
    } catch (error) {
      if (error instanceof StorageFailureError) {
        logger.error('db: quick_check falla; no se hace la copia periódica')
        return null
      }
      throw error
    }

    // 3. Copia validada en backups/periodic/.
    const path = createBackup({
      sqlite,
      userDataDir,
      appVersion,
      migrationTag,
      dir: periodicDir(userDataDir),
      now
    })
    logger.info?.('db: copia periódica hecha', { ms: Math.round(clock() - started) })

    // 4. Rotar solo si la copia fue bien. Si falla, sobra alguna copia: no pasa nada.
    try {
      rotatePeriodicBackups(userDataDir)
    } catch (error) {
      logger.warn('db: no se pudieron borrar copias periódicas antiguas', errorCode(error))
    }
    return path
  } catch (error) {
    // 5. Nunca hace fallar el arranque.
    logger.warn('db: no se pudo hacer la copia periódica', {
      code: errorCode(error),
      message: safeErrorMessage(error)
    })
    return null
  }
}
