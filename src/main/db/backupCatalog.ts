/**
 * Catálogo de copias de seguridad para Ajustes (ADR 0017 D4 y D5): lista los
 * tres tipos (`migration`, `periodic`, `previous`), les da un id opaco
 * (`'<kind>/<fileName>'`) y resuelve un id recibido por IPC **comparándolo por
 * igualdad** con la lista recién leída. Nunca se hace `join` con texto que
 * llegue del renderer.
 *
 * Los metadatos salen del nombre del fichero, de la carpeta y de `stat` (ADR
 * 0017, opción 3A): para listar no se abre ninguna BD. La validación de verdad
 * (`validateBackupFile`) solo se hace al restaurar.
 *
 * Sin Electron: recibe rutas, para poder testearlo.
 */
import { statSync } from 'node:fs'
import type { BackupEntry, BackupKind } from '@shared/backups/schema'
import {
  listBackups,
  listPeriodicBackups,
  listPreviousBackups,
  newestFirst,
  quickCheck,
  type BackupInfo
} from './backup'
import { openReadonlyDatabase, type RawConnection } from './client'
import { readBackupMigrationState, readMigrations } from './migrator'

/** Una copia del catálogo, con su ruta (solo en `main`). */
export interface CatalogBackup extends BackupInfo {
  /** Opaco: `'<kind>/<fileName>'`. */
  id: string
  kind: BackupKind
  sizeBytes: number
}

/** Tag que se usa en el nombre cuando la BD no tenía migraciones conocidas. */
export const UNKNOWN_TAG = 'unknown'

export function backupId(kind: BackupKind, fileName: string): string {
  return `${kind}/${fileName}`
}

/** Tamaño del fichero, o null si ya no existe (se ha borrado entre leer la carpeta y el `stat`). */
function sizeOrNull(path: string): number | null {
  try {
    return statSync(path).size
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

function withKind(kind: BackupKind, backups: BackupInfo[]): CatalogBackup[] {
  return backups.flatMap((backup) => {
    const sizeBytes = sizeOrNull(backup.path)
    return sizeBytes === null
      ? []
      : [{ ...backup, id: backupId(kind, backup.fileName), kind, sizeBytes }]
  })
}

/**
 * Todas las copias (los tres tipos juntos), de la más reciente a la más
 * antigua. `damaged/` no se lista. Si una carpeta existe pero no se puede
 * leer, lanza (error de `fs`).
 */
export function listCatalog(userDataDir: string): CatalogBackup[] {
  return [
    ...withKind('migration', listBackups(userDataDir)),
    ...withKind('periodic', listPeriodicBackups(userDataDir)),
    ...withKind('previous', listPreviousBackups(userDataDir))
  ].sort(newestFirst)
}

/**
 * La copia con ese id, o null si no está en la lista (ADR 0017 D4). Solo
 * compara por igualdad: un id con `..`, una ruta absoluta o un tipo que no
 * existe nunca coinciden.
 */
export function resolveBackupId(userDataDir: string, id: string): CatalogBackup | null {
  return listCatalog(userDataDir).find((backup) => backup.id === id) ?? null
}

/** Tags de las migraciones que conoce esta versión de la app (su *journal*). */
export function appMigrationTags(migrationsFolder: string): ReadonlySet<string> {
  return new Set(readMigrations(migrationsFolder).map((migration) => migration.tag))
}

/**
 * ¿Se puede restaurar según el nombre? Solo si su tag es de esta app (ADR 0017
 * D5): un tag desconocido es de un esquema más nuevo o de una BD sin
 * migraciones (`unknown`).
 */
export function isRestorableTag(tag: string, appTags: ReadonlySet<string>): boolean {
  return tag !== UNKNOWN_TAG && appTags.has(tag)
}

/** Lo que viaja al renderer: sin la ruta. */
export function toBackupEntry(backup: CatalogBackup, appTags: ReadonlySet<string>): BackupEntry {
  return {
    id: backup.id,
    kind: backup.kind,
    createdAt: backup.createdAt.toISOString(),
    appVersion: backup.appVersion,
    schemaTag: backup.migrationTag,
    sizeBytes: backup.sizeBytes,
    restorable: isRestorableTag(backup.migrationTag, appTags)
  }
}

/** Resultado de validar una copia antes de restaurarla (ADR 0017 D3 paso 2). */
export type BackupValidation = 'ok' | 'invalid' | 'newer-version'

/**
 * Abre la copia en solo lectura y comprueba que se puede restaurar: abre, es
 * SQLite, `quick_check = ok`, tiene la tabla de migraciones con alguna
 * aplicada y no es de un esquema más nuevo que la app. No escribe nada.
 *
 * Si no se pueden leer las migraciones de la app, lanza (es un fallo de la
 * app, no de la copia).
 */
export function validateBackupFile(
  filePath: string,
  migrationsFolder: string,
  openReadonly: (filePath: string) => RawConnection = openReadonlyDatabase
): BackupValidation {
  readMigrations(migrationsFolder)
  let copy: RawConnection
  try {
    copy = openReadonly(filePath)
  } catch {
    return 'invalid'
  }
  try {
    const check = quickCheck(copy.sqlite)
    if (check.length !== 1 || check[0] !== 'ok') return 'invalid'
    const state = readBackupMigrationState(copy.sqlite, migrationsFolder)
    if (!state.hasMigrationsTable || state.lastAppliedMillis === null) return 'invalid'
    return state.newerThanApp ? 'newer-version' : 'ok'
  } catch {
    // SQLITE_NOTADB, SQLITE_CORRUPT…: no es una copia que se pueda usar.
    return 'invalid'
  } finally {
    copy.close()
  }
}
