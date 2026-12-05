import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startI18n } from '../i18n/startup'
import { backupFileName, BACKUPS_DIR_NAME, listBackups } from './backup'
import { openDatabase, type RawSqlite } from './client'
import { MIGRATIONS_TABLE } from './migrator'
import {
  DATABASE_FILE_NAME,
  LEGACY_SETTINGS_FILE_NAME,
  startStorage,
  type StorageReady,
  type StorageRuntime,
  type StorageStartupOptions
} from './startup'
import { createMigrationsFolder, SOURCE_MIGRATIONS_FOLDER } from './testDatabase'

let dir: string
let userDataDir: string
let runtime: StorageRuntime | undefined
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-startup-'))
  userDataDir = join(dir, 'userData')
  mkdirSync(userDataDir)
})
afterEach(() => {
  runtime?.close()
  runtime = undefined
  rmSync(dir, { recursive: true, force: true })
})

const APP_VERSION = '1.2.3'
const NOW = new Date(Date.UTC(2026, 11, 5, 21, 30, 0))

function start(options: Partial<StorageStartupOptions> = {}): StorageRuntime {
  runtime?.close()
  runtime = startStorage({
    userDataDir,
    migrationsFolder: SOURCE_MIGRATIONS_FOLDER,
    appVersion: APP_VERSION,
    logger,
    ...options
  })
  return runtime
}

function ready(runtimeOrNot: StorageRuntime): StorageReady {
  if (runtimeOrNot.status !== 'ready') {
    throw new Error(`Se esperaba la BD lista y falló: ${runtimeOrNot.failure.kind}`)
  }
  return runtimeOrNot
}

function closeRuntime(): void {
  runtime?.close()
  runtime = undefined
}

function writeLegacy(values: Record<string, string>): void {
  writeFileSync(
    join(userDataDir, LEGACY_SETTINGS_FILE_NAME),
    JSON.stringify({ version: 1, values }),
    'utf8'
  )
}

/** Carpeta de migraciones = las reales + `extra`. */
function withExtraMigrations(...extra: { tag: string; sql: string }[]): string {
  return createMigrationsFolder(join(dir, `migrations-${extra.length}-${Math.random()}`), extra)
}

const ADD_TABLE = { tag: '0001_add_extra', sql: 'CREATE TABLE `extra` (`id` text PRIMARY KEY);' }
const BROKEN = { tag: '0001_broken', sql: 'ALTER TABLE `no_existe` ADD COLUMN `x` text;' }

/** Lee de la BD en un fichero con una conexión aparte (la de `runtime` debe estar cerrada). */
function inspect<T>(filePath: string, read: (sqlite: RawSqlite) => T): T {
  const connection = openDatabase({ filePath })
  try {
    return read(connection.sqlite)
  } finally {
    connection.close()
  }
}

function migrationCount(sqlite: RawSqlite): number {
  return (sqlite.prepare(`SELECT count(*) AS n FROM "${MIGRATIONS_TABLE}"`).get() as { n: number })
    .n
}

function settingValue(sqlite: RawSqlite, key: string): string | undefined {
  const row = sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    { value: string } | undefined
  return row?.value
}

const dbPath = (): string => join(userDataDir, DATABASE_FILE_NAME)
const sha = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex')

/** Primer arranque con las migraciones reales y un ajuste guardado. */
function createV0Database(): void {
  ready(start()).settings.set({ 'ui.locale': 'en-GB' })
  closeRuntime()
}

function expectNoPathInLogs(): void {
  const logged = JSON.stringify([logger.error.mock.calls, logger.warn.mock.calls])
  expect(logged).not.toContain(dir.replaceAll('\\', '\\\\'))
  expect(logged).not.toContain(dir)
}

describe('startStorage: arranque normal', () => {
  it('crea sona.db sin hacer copia (BD nueva) y guarda los ajustes entre arranques', () => {
    const first = ready(start())
    expect(first.backupPath).toBeNull()
    first.settings.set({ 'ui.locale': 'en-GB' })
    closeRuntime()
    expect(existsSync(dbPath())).toBe(true)
    expect(ready(start()).settings.get('ui.locale')).toBe('en-GB')
    expect(listBackups(userDataDir)).toEqual([])
  })

  it('sin migraciones pendientes no hace copia', () => {
    createV0Database()
    expect(ready(start()).backupPath).toBeNull()
    expect(listBackups(userDataDir)).toEqual([])
  })

  it('migra settings.json una vez y el idioma se conserva (incluido --lang)', () => {
    writeLegacy({ 'ui.locale': 'en-GB', 'music.noteNaming': 'letters' })
    const storage = ready(start())
    expect(existsSync(join(userDataDir, LEGACY_SETTINGS_FILE_NAME))).toBe(false)
    expect(storage.settings.get('music.noteNaming')).toBe('letters')

    const setChromiumLanguage = vi.fn()
    const i18n = startI18n({
      store: storage.settings,
      getSystemLanguages: () => ['es-ES'],
      setChromiumLanguage
    })
    expect(setChromiumLanguage).toHaveBeenCalledWith('en-GB')
    expect(i18n.initialLocale).toBe('en-GB')
  })

  it('si settings.json reaparece, no pisa lo que ya hay en la BD', () => {
    ready(start()).settings.set({ 'ui.locale': 'es' })
    closeRuntime()
    writeLegacy({ 'ui.locale': 'en-GB' })
    expect(ready(start()).settings.get('ui.locale')).toBe('es')
  })

  it('borra las copias a medias (.partial) que hayan quedado', () => {
    const backups = join(userDataDir, BACKUPS_DIR_NAME)
    mkdirSync(backups)
    writeFileSync(join(backups, 'sona-20260101-000000-v0.1.0-0000_init.db.partial'), 'x')
    writeFileSync(join(backups, 'otra-cosa.partial'), 'x')
    ready(start())
    expect(readdirSync(backups).sort()).toEqual(['otra-cosa.partial'])
  })
})

describe('startStorage: copia antes de migrar (ADR 0013 D1)', () => {
  it('con migraciones pendientes hace una copia validada y después migra', () => {
    createV0Database()
    const storage = ready(
      start({ migrationsFolder: withExtraMigrations(ADD_TABLE), deps: { now: () => NOW } })
    )
    expect(storage.backupPath).not.toBeNull()
    const backups = listBackups(userDataDir)
    expect(backups.map((b) => b.fileName)).toEqual([backupFileName(NOW, APP_VERSION, '0000_init')])
    closeRuntime()

    // La copia es la BD de antes de migrar.
    const backup = backups[0]?.path ?? ''
    expect(inspect(backup, migrationCount)).toBe(1)
    expect(inspect(backup, (sqlite) => settingValue(sqlite, 'ui.locale'))).toBe('en-GB')
    // La BD está migrada y conserva los datos.
    expect(inspect(dbPath(), migrationCount)).toBe(2)
    expect(inspect(dbPath(), (sqlite) => settingValue(sqlite, 'ui.locale'))).toBe('en-GB')
  })

  it('al restaurar una copia antigua (restored) la migra sin hacer otra copia ni rotar', () => {
    createV0Database()
    const storage = ready(
      start({ migrationsFolder: withExtraMigrations(ADD_TABLE), restored: true })
    )
    expect(storage.backupPath).toBeNull()
    expect(listBackups(userDataDir)).toEqual([])
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(2)
  })

  it('conserva las 3 copias más recientes y solo toca las que siguen el patrón', () => {
    createV0Database()
    const backups = join(userDataDir, BACKUPS_DIR_NAME)
    mkdirSync(join(backups, 'damaged'), { recursive: true })
    const old = [1, 2, 3].map((day) =>
      backupFileName(new Date(Date.UTC(2026, 0, day)), '0.1.0', '0000_init')
    )
    for (const name of old) writeFileSync(join(backups, name), 'copia antigua')
    writeFileSync(join(backups, 'mia.db'), 'de la autora')
    writeFileSync(join(backups, 'damaged', old[0] ?? ''), 'dañada')

    ready(start({ migrationsFolder: withExtraMigrations(ADD_TABLE), deps: { now: () => NOW } }))
    expect(listBackups(userDataDir).map((b) => b.fileName)).toEqual([
      backupFileName(NOW, APP_VERSION, '0000_init'),
      old[2],
      old[1]
    ])
    expect(existsSync(join(backups, 'mia.db'))).toBe(true)
    expect(existsSync(join(backups, 'damaged', old[0] ?? ''))).toBe(true)
  })

  it('si la copia falla, no migra (backup-failed)', () => {
    createV0Database()
    const result = start({
      migrationsFolder: withExtraMigrations(ADD_TABLE),
      deps: {
        createBackup: () => {
          throw new Error('fallo de prueba')
        }
      }
    })
    expect(result.status).toBe('failed')
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'backup-failed',
      code: 'Error'
    })
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(1)
    expectNoPathInLogs()
  })

  it('sin espacio libre suficiente no copia ni migra (disk-full)', () => {
    createV0Database()
    const result = start({
      migrationsFolder: withExtraMigrations(ADD_TABLE),
      deps: { readFreeSpace: () => 1024 }
    })
    expect(result.status === 'failed' && result.failure).toMatchObject({
      kind: 'disk-full',
      code: 'DISK_SPACE'
    })
    expect(result.status === 'failed' && (result.failure.requiredMb ?? 0)).toBeGreaterThanOrEqual(
      50
    )
    closeRuntime()
    expect(listBackups(userDataDir)).toEqual([])
    expect(inspect(dbPath(), migrationCount)).toBe(1)
  })

  it('si no se puede medir el espacio, avisa y sigue', () => {
    createV0Database()
    const storage = ready(
      start({
        migrationsFolder: withExtraMigrations(ADD_TABLE),
        deps: {
          readFreeSpace: () => {
            throw new Error('statfs')
          }
        }
      })
    )
    expect(storage.backupPath).not.toBeNull()
    expect(logger.warn).toHaveBeenCalledWith('db: no se pudo medir el espacio libre del disco')
  })
})

describe('startStorage: fallos (ADR 0013 D3 y D4)', () => {
  it('si la migración falla, la BD queda intacta y la copia se conserva (migration-failed)', () => {
    createV0Database()
    const result = start({ migrationsFolder: withExtraMigrations(BROKEN) })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'migration-failed',
      code: 'SQLITE_ERROR',
      migrationTag: '0001_broken'
    })
    // Ajustes en memoria solo para el idioma del diálogo (de settings.json si existe).
    expect(result.settings.get('ui.locale')).toBeUndefined()
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(1)
    expect(inspect(dbPath(), (sqlite) => settingValue(sqlite, 'ui.locale'))).toBe('en-GB')
    expect(listBackups(userDataDir)).toHaveLength(1)
    expectNoPathInLogs()
  })

  it('una BD de una versión más nueva no se toca (newer-version)', () => {
    createV0Database()
    inspect(dbPath(), (sqlite) =>
      sqlite
        .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
        .run('futura', Number.MAX_SAFE_INTEGER)
    )
    const before = sha(dbPath())
    const result = start({ migrationsFolder: withExtraMigrations(ADD_TABLE) })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'newer-version',
      code: 'NEWER_VERSION'
    })
    closeRuntime()
    expect(sha(dbPath())).toBe(before)
    expect(existsSync(`${dbPath()}-wal`)).toBe(false)
    expect(listBackups(userDataDir)).toEqual([])
  })

  it('un fichero que no es SQLite es una BD dañada (corrupt) y no se toca', () => {
    writeFileSync(dbPath(), 'esto no es una base de datos SQLite, solo texto '.repeat(50))
    writeLegacy({ 'ui.locale': 'en-GB' })
    const before = sha(dbPath())
    const result = start()
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'corrupt',
      code: 'SQLITE_NOTADB'
    })
    // settings.json sigue ahí y da el idioma del diálogo.
    expect(result.settings.get('ui.locale')).toBe('en-GB')
    expect(existsSync(join(userDataDir, LEGACY_SETTINGS_FILE_NAME))).toBe(true)
    expect(sha(dbPath())).toBe(before)
    expect(logger.error).toHaveBeenCalledOnce()
    expectNoPathInLogs()
  })

  it('otra conexión con la escritura bloqueada: locked, sin migrar', () => {
    createV0Database()
    const other = openDatabase({ filePath: dbPath() })
    try {
      other.sqlite.exec('BEGIN IMMEDIATE')
      const result = start({
        migrationsFolder: withExtraMigrations(ADD_TABLE),
        deps: { openDatabase: (options) => openDatabase({ ...options, busyTimeoutMs: 50 }) }
      })
      expect(result.status === 'failed' && result.failure).toMatchObject({
        kind: 'locked',
        code: 'SQLITE_BUSY'
      })
      other.sqlite.exec('ROLLBACK')
    } finally {
      other.close()
    }
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(1)
  })

  it('error al abrir que no se reconoce: unknown', () => {
    const result = start({
      deps: {
        openDatabase: () => {
          throw new TypeError('raro')
        }
      }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'unknown',
      code: 'TypeError'
    })
  })
})
