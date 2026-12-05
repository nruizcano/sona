/**
 * Copias de seguridad de la BD (ADR 0013 D1): antes de migrar, con
 * `VACUUM INTO`, validadas y rotadas (se conservan `BACKUPS_TO_KEEP`). También
 * restaurar una copia, apartar una BD dañada en `backups/damaged/` y apartar
 * las copias de la BD anterior en `backups/previous/` al empezar con una vacía.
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
 * rotación nunca las borre (decisión de la autora, 2026-12-05). Nunca se
 * borran automáticamente ni se ofrecen en "Restaurar copia…".
 */
export const PREVIOUS_DIR_NAME = 'previous'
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
/** Margen fijo sobre `2 × tamaño de la BD` al comprobar el espacio libre. */
export const FREE_SPACE_MARGIN_BYTES = 50 * 1024 * 1024

const PARTIAL_SUFFIX = '.partial'
/** Los tres ficheros de una BD en WAL: van siempre juntos. */
const DATABASE_SUFFIXES = ['', '-wal', '-shm'] as const

/** `sona-20261205-213000-v0.3.0-0002_add_audio_takes.db` */
const BACKUP_NAME = /^sona-(\d{8})-(\d{6})-v([0-9A-Za-z.+_-]+?)-([0-9A-Za-z_-]+)\.db$/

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
 * alguna copia en `backups/` o algún fichero `sona-*` en `backups/damaged/`
 * (p. ej. tras restaurar o apartar la BD sin poder devolverla a su sitio) o en
 * `backups/previous/` (copias apartadas al empezar con una BD vacía). Si
 * no se puede leer una carpeta (salvo que no exista), lanza: mejor un fallo
 * que crear una BD vacía a ciegas.
 */
export function hasPreviousDatabaseTraces(userDataDir: string): boolean {
  if (existsSync(markerPath(userDataDir))) return true
  if (existsSync(`${databasePath(userDataDir)}-wal`)) return true
  if (listBackups(userDataDir).length > 0) return true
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

/** Interpreta el nombre de una copia, o null si no sigue el patrón. */
export function parseBackupFileName(fileName: string): Omit<BackupInfo, 'path'> | null {
  const match = BACKUP_NAME.exec(fileName)
  if (!match) return null
  const [, day = '', time = '', appVersion = '', migrationTag = ''] = match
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

/** Copias de `backups/` (solo las que siguen el patrón), de la más reciente a la más antigua. */
export function listBackups(userDataDir: string): BackupInfo[] {
  const dir = backupsDir(userDataDir)
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  return names
    .flatMap((fileName) => {
      const info = parseBackupFileName(fileName)
      return info ? [{ ...info, path: join(dir, fileName) }] : []
    })
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() || b.fileName.localeCompare(a.fileName)
    )
}

/** Borra los `.partial` que hayan quedado de un cierre a medias (D3 paso 1). Devuelve cuántos. */
export function removePartialBackups(userDataDir: string): number {
  const dir = backupsDir(userDataDir)
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0
    throw error
  }
  let removed = 0
  for (const name of names) {
    if (name.startsWith('sona-') && name.endsWith(PARTIAL_SUFFIX)) {
      rmSync(join(dir, name), { force: true })
      removed++
    }
  }
  return removed
}

function sizeOf(path: string): number {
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
 * Comprueba que hay espacio para la copia y la migración (D1 paso 1). Lanza
 * `StorageFailureError` `disk-full` sin tocar nada. Si no se puede medir el
 * espacio, no bloquea: `VACUUM INTO` fallaría con `SQLITE_FULL` si faltara.
 */
export function ensureFreeSpace(
  userDataDir: string,
  readFree: FreeSpaceReader = readFreeSpace
): { measured: boolean } {
  const required = requiredFreeBytes(userDataDir)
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
  now = new Date(),
  openReadonly = openReadonlyDatabase
}: CreateBackupOptions): string {
  const dir = backupsDir(userDataDir)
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

/**
 * Borra las copias más antiguas y deja `keep` (D1). Solo toca ficheros con el
 * patrón de nombre directamente en `backups/`, nunca `damaged/` ni `previous/`. Llamar **solo** tras una migración que
 * haya terminado bien. Devuelve los nombres borrados.
 */
export function rotateBackups(userDataDir: string, keep = BACKUPS_TO_KEEP): string[] {
  const stale = listBackups(userDataDir).slice(keep)
  for (const backup of stale) rmSync(backup.path, { force: true })
  return stale.map((backup) => backup.fileName)
}

function damagedDir(userDataDir: string): string {
  return join(backupsDir(userDataDir), DAMAGED_DIR_NAME)
}

function previousDir(userDataDir: string): string {
  return join(backupsDir(userDataDir), PREVIOUS_DIR_NAME)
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
 * Aparta las copias de `backups/` (las que siguen el patrón) a
 * `backups/previous/` sin pisar ninguna (sufijo `-2`, `-3`…). Se llama justo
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
  const backups = listBackups(userDataDir)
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
