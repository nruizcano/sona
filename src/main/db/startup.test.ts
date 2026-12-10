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
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  DAMAGED_DIR_NAME,
  DATABASE_MARKER_FILE_NAME,
  listBackups,
  listPeriodicBackups,
  listPreviousBackups,
  moveDatabaseToDamaged,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME
} from './backup'
import {
  openDatabase,
  type DatabaseConnection,
  type OpenDatabaseOptions,
  type RawSqlite
} from './client'
import { MIGRATIONS_TABLE } from './migrator'
import { writeRestoreMarker } from './pendingRestore'
import {
  DATABASE_FILE_NAME,
  LEGACY_SETTINGS_FILE_NAME,
  startStorage,
  type StorageReady,
  type StorageRuntime,
  type StorageStartupOptions
} from './startup'
import {
  createMigrationsFolder,
  LATEST_MIGRATION_TAG,
  openMigratedDatabase,
  REAL_MIGRATION_COUNT,
  SOURCE_MIGRATIONS_FOLDER
} from './testDatabase'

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
    expect(existsSync(join(userDataDir, DATABASE_MARKER_FILE_NAME))).toBe(true)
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
    expect(backups.map((b) => b.fileName)).toEqual([
      backupFileName(NOW, APP_VERSION, LATEST_MIGRATION_TAG)
    ])
    closeRuntime()

    // La copia es la BD de antes de migrar.
    const backup = backups[0]?.path ?? ''
    expect(inspect(backup, migrationCount)).toBe(REAL_MIGRATION_COUNT)
    expect(inspect(backup, (sqlite) => settingValue(sqlite, 'ui.locale'))).toBe('en-GB')
    // La BD está migrada y conserva los datos.
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT + 1)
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
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT + 1)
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
      backupFileName(NOW, APP_VERSION, LATEST_MIGRATION_TAG),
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
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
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
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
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
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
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
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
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

/**
 * Conexión real con un fallo simulado en las FK: `PRAGMA foreign_keys = ON` lanza
 * (`'throw'`) o no hace nada (`'ignore'`), y `PRAGMA foreign_keys` responde según
 * lo que se haya pedido (`startOff`: empieza sin FK, como si no se activaran al abrir).
 */
function faultyForeignKeys(
  options: OpenDatabaseOptions,
  mode: 'throw' | 'ignore',
  startOff = false
): DatabaseConnection {
  const real = openDatabase(options)
  let off = startOff
  const stub = (value: unknown) => ({
    get: () => value,
    all: () => [value],
    run: () => ({ changes: 0 })
  })
  const sqlite: RawSqlite = {
    exec: (sql) => {
      real.sqlite.exec(sql)
    },
    prepare: (sql) => {
      if (sql === 'PRAGMA foreign_keys = OFF') off = true
      if (sql === 'PRAGMA foreign_keys = ON') {
        if (mode === 'throw') throw new Error('fallo simulado al reactivar las FK')
        return stub(undefined)
      }
      if (sql === 'PRAGMA foreign_keys') return stub({ foreign_keys: off ? 0 : 1 })
      return real.sqlite.prepare(sql)
    }
  }
  return { db: real.db, sqlite, close: () => real.close() }
}

/** `openDatabase` que usa `first` en la primera llamada y `openDatabase` real (o `next`) después. */
function openSequence(
  first: (options: OpenDatabaseOptions) => DatabaseConnection,
  next: (options: OpenDatabaseOptions) => DatabaseConnection = openDatabase
) {
  let calls = 0
  return vi.fn((options: OpenDatabaseOptions) => (calls++ === 0 ? first : next)(options))
}

function foreignKeysOn(sqlite: RawSqlite): boolean {
  return (
    (sqlite.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys === 1
  )
}

describe('startStorage: FK sin reactivar tras un COMMIT correcto', () => {
  it.each(['throw', 'ignore'] as const)(
    'no es migration-failed: reabre la conexión y sigue con la BD migrada (%s)',
    (mode) => {
      createV0Database()
      const open = openSequence((options) => faultyForeignKeys(options, mode))
      const storage = ready(
        start({
          migrationsFolder: withExtraMigrations(ADD_TABLE),
          deps: { openDatabase: open, now: () => NOW }
        })
      )
      expect(open).toHaveBeenCalledTimes(2)
      expect(foreignKeysOn(storage.database.sqlite)).toBe(true)
      expect(storage.backupPath).not.toBeNull()
      expect(storage.settings.get('ui.locale')).toBe('en-GB')
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('se reabre la conexión'),
        expect.anything()
      )
      closeRuntime()
      expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT + 1)
      expect(listBackups(userDataDir)).toHaveLength(1)
      expectNoPathInLogs()
    }
  )

  it('si al reabrir siguen sin FK: unknown (FOREIGN_KEYS_OFF), con la BD ya migrada', () => {
    createV0Database()
    const result = start({
      migrationsFolder: withExtraMigrations(ADD_TABLE),
      deps: {
        openDatabase: openSequence(
          (options) => faultyForeignKeys(options, 'ignore'),
          (options) => faultyForeignKeys(options, 'ignore', true)
        )
      }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'unknown',
      code: 'FOREIGN_KEYS_OFF'
    })
    closeRuntime()
    // Reintentar no repite la migración: ya no está pendiente.
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT + 1)
    const retried = ready(start({ migrationsFolder: withExtraMigrations(ADD_TABLE) }))
    expect(retried.backupPath).toBeNull()
  })

  it('si al reabrir la BD está bloqueada, es locked (con Reintentar), no migration-failed', () => {
    createV0Database()
    const result = start({
      migrationsFolder: withExtraMigrations(ADD_TABLE),
      deps: {
        openDatabase: openSequence(
          (options) => faultyForeignKeys(options, 'throw'),
          () => {
            throw Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' })
          }
        )
      }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'locked',
      code: 'SQLITE_BUSY'
    })
  })

  it('si la migración se deshizo y además fallan las FK, sigue siendo migration-failed', () => {
    createV0Database()
    const result = start({
      migrationsFolder: withExtraMigrations(BROKEN),
      deps: { openDatabase: openSequence((options) => faultyForeignKeys(options, 'throw')) }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'migration-failed',
      code: 'SQLITE_ERROR',
      migrationTag: '0001_broken'
    })
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
  })

  it('una conexión que abre sin FK no se usa: unknown (FOREIGN_KEYS_OFF)', () => {
    createV0Database()
    const result = start({
      deps: { openDatabase: (options) => faultyForeignKeys(options, 'ignore', true) }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'unknown',
      code: 'FOREIGN_KEYS_OFF'
    })
  })
})

describe('startStorage: nunca crea una BD vacía por error', () => {
  const marker = (): string => join(userDataDir, DATABASE_MARKER_FILE_NAME)
  const backups = (): string => join(userDataDir, BACKUPS_DIR_NAME)

  function expectMissing(result: StorageRuntime): void {
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'missing',
      code: 'DATABASE_MISSING'
    })
    expect(existsSync(dbPath())).toBe(false)
  }

  it('primer arranque de verdad (sin sona.db ni rastro): la crea sin fallo', () => {
    expect(existsSync(backups())).toBe(false)
    ready(start())
    expect(existsSync(dbPath())).toBe(true)
  })

  it('con settings.json pero sin BD anterior también es primer arranque', () => {
    writeLegacy({ 'ui.locale': 'en-GB' })
    expect(ready(start()).settings.get('ui.locale')).toBe('en-GB')
  })

  it('el marcador se escribe también con una BD que ya existía (versiones anteriores)', () => {
    createV0Database()
    rmSync(marker())
    ready(start())
    expect(existsSync(marker())).toBe(true)
  })

  it('si falta sona.db y está el marcador: missing, sin crearla', () => {
    createV0Database()
    rmSync(dbPath())
    expectMissing(start())
  })

  it('si falta sona.db y quedó en damaged/ (restaurar o apartar no pudo devolverla): missing', () => {
    createV0Database()
    rmSync(marker())
    // Lo que deja restoreBackup/moveDatabaseToDamaged si no puede devolverla a su sitio.
    moveDatabaseToDamaged(userDataDir, NOW)
    expect(readdirSync(join(backups(), DAMAGED_DIR_NAME))).not.toEqual([])
    expectMissing(start())
    // Y lo mismo en un "Reintentar" posterior.
    expectMissing(start())
  })

  it('si falta sona.db y hay copias en backups/: missing', () => {
    mkdirSync(backups())
    writeFileSync(join(backups(), backupFileName(NOW, '0.1.0', '0000_init')), 'copia')
    expectMissing(start())
  })

  it('si falta sona.db pero quedó su -wal: missing', () => {
    writeFileSync(`${dbPath()}-wal`, 'wal suelto')
    expectMissing(start())
  })

  it('backups/ vacía o con ficheros ajenos no cuenta como rastro', () => {
    mkdirSync(join(backups(), DAMAGED_DIR_NAME), { recursive: true })
    writeFileSync(join(backups(), 'mia.db'), 'de la autora')
    writeFileSync(join(backups(), DAMAGED_DIR_NAME, 'nota.txt'), 'x')
    ready(start())
  })

  it('con startEmpty (Empezar con una base de datos vacía) sí la crea', () => {
    createV0Database()
    rmSync(dbPath())
    const storage = ready(start({ startEmpty: true }))
    expect(storage.settings.get('ui.locale')).toBeUndefined()
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT)
    // Y los arranques siguientes la abren con normalidad.
    ready(start())
  })

  it('con startEmpty aparta las copias de la anterior a previous/ y la rotación ya no las toca', () => {
    createV0Database()
    rmSync(dbPath())
    const old = [1, 2, 3].map((day) =>
      backupFileName(new Date(Date.UTC(2026, 10, day)), '0.1.0', '0000_init')
    )
    mkdirSync(backups())
    for (const name of old) writeFileSync(join(backups(), name), 'copia de la anterior')
    const previous = join(backups(), PREVIOUS_DIR_NAME)

    ready(start({ startEmpty: true }))
    closeRuntime()
    expect(readdirSync(previous).sort()).toEqual([...old].sort())
    expect(listBackups(userDataDir)).toEqual([])
    expect(existsSync(marker())).toBe(true)

    // Arranque siguiente normal (sin startEmpty) y otro que migra, copia y rota.
    ready(start())
    closeRuntime()
    for (const day of [1, 2, 3]) {
      writeFileSync(
        join(backups(), backupFileName(new Date(Date.UTC(2026, 11, day)), '0.1.0', '0000_init')),
        'copia de la nueva'
      )
    }
    const storage = ready(
      start({ migrationsFolder: withExtraMigrations(ADD_TABLE), deps: { now: () => NOW } })
    )
    expect(storage.backupPath).not.toBeNull()
    expect(listBackups(userDataDir)).toHaveLength(3)
    expect(readdirSync(previous).sort()).toEqual([...old].sort())
  })

  it('con startEmpty y sin copias no crea previous/', () => {
    createV0Database()
    rmSync(dbPath())
    ready(start({ startEmpty: true }))
    expect(existsSync(join(backups(), PREVIOUS_DIR_NAME))).toBe(false)
  })

  it('si no se pueden apartar las copias, no crea la BD vacía y falla', () => {
    createV0Database()
    rmSync(dbPath())
    const name = backupFileName(NOW, '0.1.0', '0000_init')
    mkdirSync(backups())
    writeFileSync(join(backups(), name), 'copia')
    const result = start({
      startEmpty: true,
      deps: {
        moveBackupsToPrevious: () => {
          throw Object.assign(new Error(`EPERM: rename ${join(backups(), 'x')}`), {
            code: 'EPERM',
            syscall: 'rename'
          })
        }
      }
    })
    expect(result.status === 'failed' && result.failure).toEqual({
      kind: 'inaccessible',
      code: 'EPERM'
    })
    expect(existsSync(dbPath())).toBe(false)
    expect(existsSync(join(backups(), name))).toBe(true)
    expectNoPathInLogs()
    // Sin startEmpty, el siguiente intento sigue sin crearla.
    expectMissing(start())
  })

  it('previous/ con copias cuenta como rastro de una BD anterior', () => {
    mkdirSync(join(backups(), PREVIOUS_DIR_NAME), { recursive: true })
    writeFileSync(
      join(backups(), PREVIOUS_DIR_NAME, backupFileName(NOW, '0.1.0', '0000_init')),
      'copia'
    )
    expectMissing(start())
  })
})

describe('startStorage: copias periódicas (ADR 0017 D1)', () => {
  const DAY = 24 * 60 * 60 * 1000
  const periodic = (): string => join(userDataDir, BACKUPS_DIR_NAME, PERIODIC_DIR_NAME)

  function writePeriodic(date: Date): string {
    mkdirSync(periodic(), { recursive: true })
    const name = backupFileName(date, '0.1.0', '0000_init')
    writeFileSync(join(periodic(), name), 'copia periódica')
    return name
  }

  it('con una BD que ya existía y sin periódicas, hace una al arrancar', () => {
    createV0Database()
    const storage = ready(start({ deps: { now: () => NOW } }))
    expect(storage.periodicBackupPath).toBe(
      join(periodic(), backupFileName(NOW, APP_VERSION, LATEST_MIGRATION_TAG))
    )
    expect(storage.backupPath).toBeNull()
    closeRuntime()
    expect(inspect(storage.periodicBackupPath ?? '', (s) => settingValue(s, 'ui.locale'))).toBe(
      'en-GB'
    )
  })

  it('con una periódica de hace más de 7 días hace otra y rota solo las periódicas', () => {
    createV0Database()
    const old = [40, 30, 20, 8].map((days) => writePeriodic(new Date(NOW.getTime() - days * DAY)))
    const migration = backupFileName(new Date(Date.UTC(2025, 0, 1)), '0.1.0', '0000_init')
    writeFileSync(join(userDataDir, BACKUPS_DIR_NAME, migration), 'copia de migración')
    mkdirSync(join(userDataDir, BACKUPS_DIR_NAME, PREVIOUS_DIR_NAME))
    writeFileSync(join(userDataDir, BACKUPS_DIR_NAME, PREVIOUS_DIR_NAME, old[0] ?? ''), 'aparte')

    ready(start({ deps: { now: () => NOW } }))
    expect(listPeriodicBackups(userDataDir).map((b) => b.fileName)).toEqual([
      backupFileName(NOW, APP_VERSION, LATEST_MIGRATION_TAG),
      old[3],
      old[2]
    ])
    expect(listBackups(userDataDir).map((b) => b.fileName)).toEqual([migration])
    expect(readdirSync(join(userDataDir, BACKUPS_DIR_NAME, PREVIOUS_DIR_NAME))).toEqual([old[0]])
  })

  it('con una periódica reciente no hace ninguna', () => {
    createV0Database()
    const recent = writePeriodic(new Date(NOW.getTime() - 2 * DAY))
    expect(ready(start({ deps: { now: () => NOW } })).periodicBackupPath).toBeNull()
    expect(readdirSync(periodic())).toEqual([recent])
  })

  it('no la hace con una BD creada en este arranque', () => {
    expect(ready(start({ deps: { now: () => NOW } })).periodicBackupPath).toBeNull()
    expect(existsSync(periodic())).toBe(false)
  })

  it('no la hace con restored ni con startEmpty', () => {
    createV0Database()
    expect(ready(start({ restored: true })).periodicBackupPath).toBeNull()
    closeRuntime()
    rmSync(dbPath())
    expect(ready(start({ startEmpty: true })).periodicBackupPath).toBeNull()
    expect(existsSync(periodic())).toBe(false)
  })

  it('si además se migra, hace las dos copias; la periódica con el tag ya migrado', () => {
    createV0Database()
    const storage = ready(
      start({ migrationsFolder: withExtraMigrations(ADD_TABLE), deps: { now: () => NOW } })
    )
    expect(storage.backupPath).toBe(
      join(userDataDir, BACKUPS_DIR_NAME, backupFileName(NOW, APP_VERSION, LATEST_MIGRATION_TAG))
    )
    expect(storage.periodicBackupPath).toBe(
      join(periodic(), backupFileName(NOW, APP_VERSION, ADD_TABLE.tag))
    )
  })

  it('si la copia periódica falla, la app arranca igual y solo avisa', () => {
    createV0Database()
    const storage = ready(
      start({
        deps: {
          now: () => NOW,
          createBackup: () => {
            throw Object.assign(new Error('database or disk is full'), { code: 'SQLITE_FULL' })
          }
        }
      })
    )
    expect(storage.periodicBackupPath).toBeNull()
    expect(storage.settings.get('ui.locale')).toBe('en-GB')
    expect(logger.warn).toHaveBeenCalledWith('db: no se pudo hacer la copia periódica', {
      code: 'SQLITE_FULL',
      message: 'database or disk is full'
    })
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('sin espacio para la periódica, arranca igual', () => {
    createV0Database()
    const storage = ready(start({ deps: { now: () => NOW, readFreeSpace: () => 1024 } }))
    expect(storage.periodicBackupPath).toBeNull()
  })
})

describe('startStorage: restauración pendiente (ADR 0017 D3)', () => {
  const BACKUP_DATE = new Date(Date.UTC(2026, 10, 20, 8, 0, 0))
  const periodic = (): string => join(userDataDir, BACKUPS_DIR_NAME, PERIODIC_DIR_NAME)

  /** sona.db con 'en-GB' y una copia periódica (de `folder`) con 'es'. Devuelve su id. */
  function prepare(folder = SOURCE_MIGRATIONS_FOLDER): string {
    createV0Database()
    mkdirSync(periodic(), { recursive: true })
    const name = backupFileName(BACKUP_DATE, '0.1.0', '0000_init')
    const copy = openMigratedDatabase(join(periodic(), name), folder)
    copy.sqlite.exec(
      "INSERT INTO settings (key, value, updated_at) VALUES ('ui.locale', 'es', '2026-11-20')"
    )
    copy.close()
    return `periodic/${name}`
  }

  it('aplica la restauración antes de abrir, sin copia periódica, y lo devuelve', () => {
    const id = prepare()
    writeRestoreMarker(userDataDir, id, NOW)
    const storage = ready(start({ deps: { now: () => NOW } }))
    expect(storage.pendingRestore).toEqual({ status: 'restored', backupCreatedAt: BACKUP_DATE })
    expect(storage.settings.get('ui.locale')).toBe('es')
    expect(storage.periodicBackupPath).toBeNull()
    expect(listPeriodicBackups(userDataDir)).toHaveLength(1)
    closeRuntime()
    // La BD anterior, guardada aparte.
    const [saved] = listPreviousBackups(userDataDir)
    expect(inspect(saved?.path ?? '', (s) => settingValue(s, 'ui.locale'))).toBe('en-GB')
    // El arranque siguiente ya no tiene restauración pendiente.
    expect(ready(start({ deps: { now: () => NOW } })).pendingRestore).toBeNull()
  })

  it('una copia de un esquema anterior se migra sin hacer copia de migración', () => {
    const id = prepare()
    writeRestoreMarker(userDataDir, id, NOW)
    const storage = ready(
      start({ migrationsFolder: withExtraMigrations(ADD_TABLE), deps: { now: () => NOW } })
    )
    expect(storage.pendingRestore).toMatchObject({ status: 'restored' })
    expect(storage.backupPath).toBeNull()
    expect(listBackups(userDataDir)).toEqual([])
    closeRuntime()
    expect(inspect(dbPath(), migrationCount)).toBe(REAL_MIGRATION_COUNT + 1)
  })

  it('si falla, arranca con la BD de siempre y devuelve el código', () => {
    prepare()
    writeRestoreMarker(userDataDir, 'periodic/no-existe.db', NOW)
    const storage = ready(start({ deps: { now: () => NOW } }))
    expect(storage.pendingRestore).toEqual({ status: 'failed', code: 'NOT_FOUND' })
    expect(storage.settings.get('ui.locale')).toBe('en-GB')
    expectNoPathInLogs()
  })

  it('el resultado también llega si después la BD falla', () => {
    writeFileSync(dbPath(), 'esto no es una base de datos SQLite, solo texto '.repeat(50))
    writeFileSync(join(userDataDir, 'sona.db.restore-pending'), '{roto')
    const result = start()
    expect(result.status).toBe('failed')
    expect(result.pendingRestore).toEqual({ status: 'failed', code: 'INVALID_MARKER' })
  })

  it('borra un sona.db.restoring que haya quedado de un cierre a medias', () => {
    createV0Database()
    writeFileSync(`${dbPath()}.restoring`, 'a medias')
    expect(ready(start()).pendingRestore).toBeNull()
    expect(existsSync(`${dbPath()}.restoring`)).toBe(false)
  })
})
