/**
 * Copias de seguridad de la BD (ADR 0013 D1): antes de migrar, con
 * `VACUUM INTO`, validadas y rotadas (se conservan `BACKUPS_TO_KEEP`). También
 * restaurar una copia, apartar una BD dañada en `backups/damaged/` y apartar
 * las copias de la BD anterior en `backups/previous/` al empezar con una vacía.
 *
 * Tipos de copia (ADR 0017 D2), según la carpeta:
 * - `migration`: directamente en `backups/` (antes de migrar).
 * - `periodic`: en `backups/periodic/` (una cada 7 días al arrancar, D1).
 * - `previous`: en `backups/previous/` (BD anterior a empezar de cero o a
 *   restaurar una copia desde Ajustes). Nunca se rota.
 * `damaged/` no es un tipo de copia: no se lista ni se ofrece.
 *
 * Todo síncrono (el arranque es síncrono antes de `ready`, ADR 0012 D3). Sin
 * Electron ni driver: recibe rutas y `RawSqlite`, para poder testearlo.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statfsSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import { openReadonlyDatabase, type RawConnection, type RawSqlite } from './client'
import { FAILURE_CODES, StorageFailureError } from './failure'
import { MIGRATIONS_TABLE } from './migrator'

export const DATABASE_FILE_NAME = 'sona.db'
export const BACKUPS_DIR_NAME = 'backups'
export const DAMAGED_DIR_NAME = 'damaged'
/**
 * Copias de la BD anterior, apartadas al empezar con una BD vacía para que la
 * rotación nunca las borre (decisión de la autora, 2026-12-06). Nunca se
 * borran automáticamente ni se ofrecen en "Restaurar copia…".
 */
export const PREVIOUS_DIR_NAME = 'previous'
/** Copias periódicas (ADR 0017 D1). Se rotan aparte de las de migración. */
export const PERIODIC_DIR_NAME = 'periodic'
/**
 * Marcador junto a `sona.db`: se escribe al abrirla bien y dice que en esta
 * carpeta ya hubo una BD. Si luego falta `sona.db`, no se crea otra vacía sin
 * preguntar (ver `hasPreviousDatabaseTraces`).
 */
export const DATABASE_MARKER_FILE_NAME = 'sona.db.created'
const DATABASE_MARKER_CONTENT =
  'Sona uses this file to detect a missing database. Do not delete it.\n'
/** Copias automáticas que se conservan (respuesta 1 de la autora). */
export const BACKUPS_TO_KEEP = 3
/** Copias periódicas que se conservan, aparte de las de migración (ADR 0017 D1). */
export const PERIODIC_BACKUPS_TO_KEEP = 3
/** Margen fijo sobre `2 × tamaño de la BD` al comprobar el espacio libre. */
export const FREE_SPACE_MARGIN_BYTES = 50 * 1024 * 1024

export const PARTIAL_SUFFIX = '.partial'
/** Los tres ficheros de una BD en WAL: van siempre juntos. */
const DATABASE_SUFFIXES = ['', '-wal', '-shm'] as const

/** `sona-20261205-213000-v0.3.0-0002_add_audio_takes.db` */
const BACKUP_NAME = /^sona-(\d{8})-(\d{6})-v([0-9A-Za-z.+_-]+?)-([0-9A-Za-z_-]+)\.db$/
/** Sufijo `-2`, `-3`… que añade `freeName` al apartar una copia sin pisar otra. */
const COPY_SUFFIX = /-\d+$/

export interface BackupInfo {
  fileName: string
  path: string
  /** Momento en que se hizo (del nombre, en UTC). */
  createdAt: Date
  appVersion: string
  /** tag de la última migración aplicada cuando se hizo. */
  migrationTag: string
}

export function backupsDir(userDataDir: string): string {
  return join(userDataDir, BACKUPS_DIR_NAME)
}

export function periodicDir(userDataDir: string): string {
  return join(backupsDir(userDataDir), PERIODIC_DIR_NAME)
}

export function previousDir(userDataDir: string): string {
  return join(backupsDir(userDataDir), PREVIOUS_DIR_NAME)
}

function damagedDir(userDataDir: string): string {
  return join(backupsDir(userDataDir), DAMAGED_DIR_NAME)
}

export function databasePath(userDataDir: string): string {
  return join(userDataDir, DATABASE_FILE_NAME)
}

function markerPath(userDataDir: string): string {
  return join(userDataDir, DATABASE_MARKER_FILE_NAME)
}

/** Escribe el marcador si falta (tras abrir bien la BD). Puede lanzar. */
export function markDatabaseCreated(userDataDir: string): void {
  const path = markerPath(userDataDir)
  if (!existsSync(path)) writeFileSync(path, DATABASE_MARKER_CONTENT, 'utf8')
}

function namesIn(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/**
 * ¿Hay rastro de que en esta carpeta hubo una BD? (ADR 0013: nunca arrancar con
 * una BD vacía por error). Sí si existe el marcador, un `sona.db-wal` suelto,
 * alguna copia en `backups/` o en `backups/periodic/` (ADR 0017 D2) o algún
 * fichero `sona-*` en `backups/damaged/`
 * (p. ej. tras restaurar o apartar la BD sin poder devolverla a su sitio) o en
 * `backups/previous/` (copias apartadas al empezar con una BD vacía). Si
 * no se puede leer una carpeta (salvo que no exista), lanza: mejor un fallo
 * que crear una BD vacía a ciegas.
 */
export function hasPreviousDatabaseTraces(userDataDir: string): boolean {
  if (existsSync(markerPath(userDataDir))) return true
  if (existsSync(`${databasePath(userDataDir)}-wal`)) return true
  if (listBackups(userDataDir).length > 0) return true
  if (listPeriodicBackups(userDataDir).length > 0) return true
  return [damagedDir(userDataDir), previousDir(userDataDir)].some((dir) =>
    namesIn(dir).some((name) => name.startsWith('sona-'))
  )
}

/** `AAAAMMDD-HHmmss` en UTC. */
export function timestampOf(date: Date): string {
  const iso = date.toISOString() // 2026-12-05T21:30:00.000Z
  return `${iso.slice(0, 10).replaceAll('-', '')}-${iso.slice(11, 19).replaceAll(':', '')}`
}

function safeNamePart(value: string): string {
  const cleaned = value.replace(/[^0-9A-Za-z.+_-]/g, '_')
  return cleaned === '' ? 'unknown' : cleaned
}

/** Nombre de una copia (ADR 0013 D1). */
export function backupFileName(date: Date, appVersion: string, migrationTag: string): string {
  return `sona-${timestampOf(date)}-v${safeNamePart(appVersion)}-${safeNamePart(migrationTag)}.db`
}

export interface ParseBackupOptions {
  /**
   * Quita del *tag* un sufijo final `-<n>` (lo añade `freeName` en
   * `previous/`; los *tags* de drizzle-kit usan `_`, nunca `-`). ADR 0017 D2.
   */
  stripCopySuffix?: boolean
}

/** Interpreta el nombre de una copia, o null si no sigue el patrón. */
export function parseBackupFileName(
  fileName: string,
  { stripCopySuffix = false }: ParseBackupOptions = {}
): Omit<BackupInfo, 'path'> | null {
  const match = BACKUP_NAME.exec(fileName)
  if (!match) return null
  const [, day = '', time = '', appVersion = '', rawTag = ''] = match
  const migrationTag = stripCopySuffix ? rawTag.replace(COPY_SUFFIX, '') : rawTag
  if (migrationTag === '') return null
  const createdAt = new Date(
    Date.UTC(
      Number(day.slice(0, 4)),
      Number(day.slice(4, 6)) - 1,
      Number(day.slice(6, 8)),
      Number(time.slice(0, 2)),
      Number(time.slice(2, 4)),
      Number(time.slice(4, 6))
    )
  )
  if (Number.isNaN(createdAt.getTime())) return null
  return { fileName, createdAt, appVersion, migrationTag }
}

/** De la más reciente a la más antigua (y, a igual fecha, por nombre descendente). */
export function newestFirst(a: BackupInfo, b: BackupInfo): number {
  return b.createdAt.getTime() - a.createdAt.getTime() || b.fileName.localeCompare(a.fileName)
}

/**
 * Copias (ficheros con el patrón de nombre) directamente en `dir`, de la más
 * reciente a la más antigua. Una carpeta que no existe no tiene copias; otro
 * error al leerla se lanza.
 */
export function listBackupsInDir(dir: string, options: ParseBackupOptions = {}): BackupInfo[] {
  return namesIn(dir)
    .flatMap((fileName) => {
      const info = parseBackupFileName(fileName, options)
      return info ? [{ ...info, path: join(dir, fileName) }] : []
    })
    .sort(newestFirst)
}

/** Copias de migración: las de `backups/` (solo las que siguen el patrón), más reciente primero. */
export function listBackups(userDataDir: string): BackupInfo[] {
  return listBackupsInDir(backupsDir(userDataDir))
}

/** Copias periódicas (`backups/periodic/`), más reciente primero (ADR 0017 D1). */
export function listPeriodicBackups(userDataDir: string): BackupInfo[] {
  return listBackupsInDir(periodicDir(userDataDir))
}

/** Copias apartadas (`backups/previous/`), más reciente primero; admite el sufijo `-2`… (ADR 0017 D2). */
export function listPreviousBackups(userDataDir: string): BackupInfo[] {
  return listBackupsInDir(previousDir(userDataDir), { stripCopySuffix: true })
}

/**
 * Copias que ofrece el diálogo de fallo al arrancar (ADR 0017 D2): las de
 * migración y las periódicas juntas, más reciente primero. Sin `previous/`.
 */
export function listRecoveryBackups(userDataDir: string): BackupInfo[] {
  return [...listBackups(userDataDir), ...listPeriodicBackups(userDataDir)].sort(newestFirst)
}

/**
 * Borra los `.partial` que hayan quedado de un cierre a medias (D3 paso 1) en
 * `backups/`, `backups/periodic/` y `backups/previous/` (ADR 0017 D2).
 * Devuelve cuántos.
 */
export function removePartialBackups(userDataDir: string): number {
  let removed = 0
  for (const dir of [backupsDir(userDataDir), periodicDir(userDataDir), previousDir(userDataDir)]) {
    for (const name of namesIn(dir)) {
      if (name.startsWith('sona-') && name.endsWith(PARTIAL_SUFFIX)) {
        rmSync(join(dir, name), { force: true })
        removed++
      }
    }
  }
  return removed
}

export function sizeOf(path: string): number {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}

/** Bytes libres del disco de `dir` (`bavail × bsize`). */
export type FreeSpaceReader = (dir: string) => number

export const readFreeSpace: FreeSpaceReader = (dir) => {
  const stats = statfsSync(dir)
  return Number(stats.bavail) * Number(stats.bsize)
}

/** Bytes que hacen falta para copiar y migrar: `2 × (sona.db + -wal) + 50 MB`. */
export function requiredFreeBytes(userDataDir: string): number {
  const dbPath = databasePath(userDataDir)
  return 2 * (sizeOf(dbPath) + sizeOf(`${dbPath}-wal`)) + FREE_SPACE_MARGIN_BYTES
}

/**
 * Bytes que hacen falta para restaurar una copia (ADR 0017 D3 paso 3): la copia
 * de la BD actual y la copia elegida, `sona.db (+ -wal) + copia + 50 MB`.
 */
export function requiredRestoreBytes(userDataDir: string, backupSizeBytes: number): number {
  const dbPath = databasePath(userDataDir)
  return (
    sizeOf(dbPath) +
    sizeOf(`${dbPath}-wal`) +
    Math.max(0, backupSizeBytes) +
    FREE_SPACE_MARGIN_BYTES
  )
}

/**
 * Comprueba que hay espacio para la copia y la migración (D1 paso 1). Lanza
 * `StorageFailureError` `disk-full` sin tocar nada. Si no se puede medir el
 * espacio, no bloquea: `VACUUM INTO` fallaría con `SQLITE_FULL` si faltara.
 * `required` sustituye a la fórmula de la copia y la migración (restaurar usa
 * `requiredRestoreBytes`).
 */
export function ensureFreeSpace(
  userDataDir: string,
  readFree: FreeSpaceReader = readFreeSpace,
  required: number = requiredFreeBytes(userDataDir)
): { measured: boolean } {
  let free: number
  try {
    free = readFree(userDataDir)
  } catch {
    return { measured: false }
  }
  if (free < required) {
    throw new StorageFailureError({
      kind: 'disk-full',
      code: FAILURE_CODES.diskSpace,
      requiredMb: Math.ceil(required / (1024 * 1024))
    })
  }
  return { measured: true }
}

/** Resultado de `PRAGMA quick_check`: `['ok']` si está bien. */
export function quickCheck(sqlite: RawSqlite): string[] {
  const rows = sqlite.prepare('PRAGMA quick_check').all() as { quick_check: string }[]
  return rows.map((row) => row.quick_check)
}

/** Lanza `corrupt` si `quick_check` no devuelve `ok` (D1 paso 2). */
export function ensureNotCorrupt(sqlite: RawSqlite): void {
  const result = quickCheck(sqlite)
  if (result.length !== 1 || result[0] !== 'ok') {
    throw new StorageFailureError(
      { kind: 'corrupt', code: FAILURE_CODES.quickCheck },
      'quick_check no devuelve ok'
    )
  }
}

function migrationCount(sqlite: RawSqlite): number {
  const row = sqlite.prepare(`SELECT count(*) AS n FROM "${MIGRATIONS_TABLE}"`).get() as
    { n: number } | undefined
  return row?.n ?? 0
}

/** Literal de texto de SQL (comillas simples dobladas). */
function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export interface CreateBackupOptions {
  /** Conexión abierta a `sona.db`, **fuera** de cualquier transacción. */
  sqlite: RawSqlite
  userDataDir: string
  appVersion: string
  /** tag de la última migración aplicada. */
  migrationTag: string
  /**
   * Carpeta de destino (por defecto `backups/`, las de migración). ADR 0017:
   * `backups/periodic/` para las periódicas y `backups/previous/` para la
   * copia de la BD actual antes de restaurar otra.
   */
  dir?: string
  now?: Date
  /** Para los tests. */
  openReadonly?: (filePath: string) => RawConnection
}

/**
 * Hace una copia validada de la BD (D1 pasos 3–5): `VACUUM INTO` a un
 * `.partial`, comprobación en solo lectura (`quick_check = ok` y mismas filas en
 * `__drizzle_migrations`) y renombrado a `.db`. Si algo falla, borra el
 * `.partial` y lanza. Devuelve la ruta de la copia.
 */
export function createBackup({
  sqlite,
  userDataDir,
  appVersion,
  migrationTag,
  dir = backupsDir(userDataDir),
  now = new Date(),
  openReadonly = openReadonlyDatabase
}: CreateBackupOptions): string {
  mkdirSync(dir, { recursive: true })
  const finalPath = join(dir, backupFileName(now, appVersion, migrationTag))
  if (existsSync(finalPath)) throw new Error('Ya existe una copia con ese nombre')
  const partialPath = `${finalPath}${PARTIAL_SUFFIX}`
  rmSync(partialPath, { force: true })

  try {
    sqlite.exec(`VACUUM INTO ${sqlString(partialPath)}`)

    const expectedMigrations = migrationCount(sqlite)
    const copy = openReadonly(partialPath)
    try {
      const check = quickCheck(copy.sqlite)
      if (check.length !== 1 || check[0] !== 'ok') {
        throw new Error('La copia no pasa quick_check')
      }
      if (migrationCount(copy.sqlite) !== expectedMigrations) {
        throw new Error('La copia no tiene las mismas migraciones que la BD')
      }
    } finally {
      copy.close()
    }

    renameSync(partialPath, finalPath)
    return finalPath
  } catch (error) {
    rmSync(partialPath, { force: true })
    throw error
  }
}

function removeStale(backups: BackupInfo[], keep: number): string[] {
  const stale = backups.slice(keep)
  for (const backup of stale) rmSync(backup.path, { force: true })
  return stale.map((backup) => backup.fileName)
}

/**
 * Borra las copias de migración más antiguas y deja `keep` (D1). Solo toca
 * ficheros con el patrón de nombre directamente en `backups/`, nunca
 * `periodic/`, `damaged/` ni `previous/`. Llamar **solo** tras una migración
 * que haya terminado bien. Devuelve los nombres borrados.
 */
export function rotateBackups(userDataDir: string, keep = BACKUPS_TO_KEEP): string[] {
  return removeStale(listBackups(userDataDir), keep)
}

/**
 * Borra las copias periódicas más antiguas y deja `keep` (ADR 0017 D1). Solo
 * toca ficheros con el patrón de nombre directamente en `backups/periodic/`.
 * Llamar **solo** tras una copia periódica que haya ido bien. Devuelve los
 * nombres borrados.
 */
export function rotatePeriodicBackups(
  userDataDir: string,
  keep = PERIODIC_BACKUPS_TO_KEEP
): string[] {
  return removeStale(listPeriodicBackups(userDataDir), keep)
}

/** Un nombre libre en `dir` para `fileName` (`x.db`, `x-2.db`, `x-3.db`…). */
function freeName(dir: string, fileName: string): string {
  const stem = fileName.endsWith('.db') ? fileName.slice(0, -'.db'.length) : fileName
  const extension = fileName.slice(stem.length)
  for (let n = 1; ; n++) {
    const name = n === 1 ? fileName : `${stem}-${n}${extension}`
    if (!existsSync(join(dir, name))) return name
  }
}

/** `renameSync` sustituible en los tests. */
export type RenameFile = (from: string, to: string) => void

/**
 * Aparta las copias de `backups/` y de `backups/periodic/` (las que siguen el
 * patrón; ADR 0017 D2) a `backups/previous/` sin pisar ninguna (sufijo `-2`,
 * `-3`…). Se llama justo
 * antes de crear una BD vacía (`startEmpty`), para que la rotación de las
 * copias de la BD nueva nunca borre las de la anterior.
 *
 * Si una no se puede mover, devuelve a `backups/` las ya movidas (si tampoco
 * se puede, se quedan en `previous/`: no se pierden) y lanza, para que **no**
 * se cree la BD vacía con copias que la rotación podría borrar. Devuelve las
 * rutas nuevas.
 */
export function moveBackupsToPrevious(
  userDataDir: string,
  rename: RenameFile = renameSync
): string[] {
  const backups = [...listBackups(userDataDir), ...listPeriodicBackups(userDataDir)]
  if (backups.length === 0) return []
  const dir = previousDir(userDataDir)
  mkdirSync(dir, { recursive: true })
  const moved: [from: string, to: string][] = []
  try {
    for (const backup of backups) {
      const to = join(dir, freeName(dir, backup.fileName))
      rename(backup.path, to)
      moved.push([backup.path, to])
    }
  } catch (error) {
    for (const [from, to] of moved.reverse()) {
      try {
        if (!existsSync(from)) rename(to, from)
      } catch {
        // Se queda en previous/: no se pierde y la rotación no la toca.
      }
    }
    throw error
  }
  return moved.map(([, to]) => to)
}

/** Un nombre libre en `damaged/` para la BD apartada (`sona-<fecha>.db`, `-2`, `-3`…). */
function damagedBaseName(dir: string, now: Date): string {
  const stamp = timestampOf(now)
  for (let n = 1; ; n++) {
    const base = n === 1 ? `sona-${stamp}.db` : `sona-${stamp}-${n}.db`
    if (DATABASE_SUFFIXES.every((suffix) => !existsSync(join(dir, `${base}${suffix}`)))) {
      return base
    }
  }
}

/**
 * Aparta `sona.db`, `-wal` y `-shm` (los tres juntos) a `backups/damaged/`
 * (D1, "Restaurar una copia" paso 1). Nunca se borran. **Sin conexión abierta.**
 * Si un fichero no se puede mover, devuelve a su sitio los ya movidos y lanza.
 * Devuelve las rutas nuevas.
 */
export function moveDatabaseToDamaged(userDataDir: string, now = new Date()): string[] {
  const dir = damagedDir(userDataDir)
  mkdirSync(dir, { recursive: true })
  const base = damagedBaseName(dir, now)
  const source = databasePath(userDataDir)
  const moved: [from: string, to: string][] = []
  try {
    for (const suffix of DATABASE_SUFFIXES) {
      const from = `${source}${suffix}`
      if (!existsSync(from)) continue
      const to = join(dir, `${base}${suffix}`)
      renameSync(from, to)
      moved.push([from, to])
    }
  } catch (error) {
    for (const [from, to] of moved.reverse()) {
      try {
        renameSync(to, from)
      } catch {
        // Se queda en damaged/: no se pierde, pero sona.db puede faltar.
      }
    }
    throw error
  }
  return moved.map(([, to]) => to)
}

/**
 * Restaura una copia (D1): aparta la BD actual a `damaged/`, copia la copia a
 * `sona.db.restoring` y la renombra a `sona.db`. **Sin conexión abierta.** Si la
 * copia falla, devuelve la BD apartada a su sitio (para no arrancar con una BD
 * vacía por error) y lanza. La copia original se queda en `backups/`.
 */
export function restoreBackup(userDataDir: string, backupPath: string, now = new Date()): void {
  const target = databasePath(userDataDir)
  const restoring = `${target}.restoring`
  rmSync(restoring, { force: true })
  const moved = moveDatabaseToDamaged(userDataDir, now)
  try {
    copyFileSync(backupPath, restoring)
    renameSync(restoring, target)
  } catch (error) {
    rmSync(restoring, { force: true })
    for (const path of moved) {
      const suffix = DATABASE_SUFFIXES.find((s) => s !== '' && path.endsWith(s)) ?? ''
      try {
        renameSync(path, `${target}${suffix}`)
      } catch {
        // Se queda en damaged/.
      }
    }
    throw error
  }
}
