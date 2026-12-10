import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  createBackup,
  DAMAGED_DIR_NAME,
  databasePath,
  ensureFreeSpace,
  ensureNotCorrupt,
  FREE_SPACE_MARGIN_BYTES,
  hasPreviousDatabaseTraces,
  listBackups,
  listPeriodicBackups,
  listPreviousBackups,
  listRecoveryBackups,
  moveBackupsToPrevious,
  moveDatabaseToDamaged,
  parseBackupFileName,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME,
  removePartialBackups,
  requiredFreeBytes,
  requiredRestoreBytes,
  restoreBackup,
  rotateBackups,
  rotatePeriodicBackups
} from './backup'
import { openReadonlyDatabase, type DatabaseConnection, type RawSqlite } from './client'
import { StorageFailureError } from './failure'
import { MIGRATIONS_TABLE } from './migrator'
import { openMigratedDatabase, REAL_MIGRATION_COUNT } from './testDatabase'

let dir: string
let connection: DatabaseConnection | undefined

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-backup-'))
})
afterEach(() => {
  connection?.close()
  connection = undefined
  rmSync(dir, { recursive: true, force: true })
})

const NOW = new Date(Date.UTC(2026, 11, 5, 21, 30, 0))
const backups = (): string => join(dir, BACKUPS_DIR_NAME)

function openSona(userDataDir = dir): DatabaseConnection {
  connection = openMigratedDatabase(databasePath(userDataDir))
  connection.sqlite.exec(
    "INSERT INTO settings (key, value, updated_at) VALUES ('ui.locale', 'en-GB', '2026-12-05')"
  )
  return connection
}

function closeSona(): void {
  connection?.close()
  connection = undefined
}

function readSetting(filePath: string): string | undefined {
  const copy = openReadonlyDatabase(filePath)
  try {
    const row = copy.sqlite.prepare("SELECT value FROM settings WHERE key = 'ui.locale'").get() as
      { value: string } | undefined
    return row?.value
  } finally {
    copy.close()
  }
}

describe('nombre de las copias', () => {
  it('sigue el formato de la ADR y se puede interpretar', () => {
    const name = backupFileName(NOW, '0.3.0', '0002_add_audio_takes')
    expect(name).toBe('sona-20261205-213000-v0.3.0-0002_add_audio_takes.db')
    expect(parseBackupFileName(name)).toEqual({
      fileName: name,
      createdAt: NOW,
      appVersion: '0.3.0',
      migrationTag: '0002_add_audio_takes'
    })
  })

  it('limpia caracteres raros de la versión y del tag', () => {
    expect(backupFileName(NOW, '1.0.0 beta/1', '')).toBe(
      'sona-20261205-213000-v1.0.0_beta_1-unknown.db'
    )
  })

  it('no reconoce otros ficheros', () => {
    for (const name of [
      'sona.db',
      'mia.db',
      'sona-2026-v1-x.db',
      'sona-20261205-213000-v1-x.db.partial'
    ]) {
      expect(parseBackupFileName(name)).toBeNull()
    }
  })
})

describe('createBackup (D1)', () => {
  it('hace una copia con VACUUM INTO, validada, en backups/', () => {
    const { sqlite } = openSona()
    const path = createBackup({
      sqlite,
      userDataDir: dir,
      appVersion: '0.1.0',
      migrationTag: '0000_init',
      now: NOW
    })
    expect(path).toBe(join(backups(), 'sona-20261205-213000-v0.1.0-0000_init.db'))
    expect(readdirSync(backups())).toEqual(['sona-20261205-213000-v0.1.0-0000_init.db'])
    expect(readSetting(path)).toBe('en-GB')
    const copy = openReadonlyDatabase(path)
    try {
      expect(copy.sqlite.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' })
      expect(copy.sqlite.prepare(`SELECT count(*) AS n FROM "${MIGRATIONS_TABLE}"`).get()).toEqual({
        n: REAL_MIGRATION_COUNT
      })
    } finally {
      copy.close()
    }
  })

  it('la ruta con comillas se escapa como literal de SQL', () => {
    const userDataDir = join(dir, "carpeta 'rara'")
    mkdirSync(userDataDir)
    const { sqlite } = openSona(userDataDir)
    const path = createBackup({
      sqlite,
      userDataDir,
      appVersion: '0.1.0',
      migrationTag: '0000_init',
      now: NOW
    })
    expect(readSetting(path)).toBe('en-GB')
  })

  it('si la validación falla, borra el .partial y lanza', () => {
    const { sqlite } = openSona()
    const badCheck: RawSqlite = {
      exec: () => undefined,
      prepare: (sql) => ({
        get: () => ({ n: 1 }),
        all: () => (sql.startsWith('PRAGMA quick_check') ? [{ quick_check: 'mal' }] : []),
        run: () => ({ changes: 0 })
      })
    }
    expect(() =>
      createBackup({
        sqlite,
        userDataDir: dir,
        appVersion: '0.1.0',
        migrationTag: '0000_init',
        now: NOW,
        openReadonly: () => ({ sqlite: badCheck, close: () => undefined })
      })
    ).toThrow(/quick_check/)
    expect(readdirSync(backups())).toEqual([])
  })

  it('si ya existe una copia con ese nombre, no la pisa', () => {
    const { sqlite } = openSona()
    const options = {
      sqlite,
      userDataDir: dir,
      appVersion: '0.1.0',
      migrationTag: '0000_init',
      now: NOW
    }
    const path = createBackup(options)
    writeFileSync(path, 'copia anterior')
    expect(() => createBackup(options)).toThrow()
    expect(readFileSync(path, 'utf8')).toBe('copia anterior')
    expect(readdirSync(backups())).toHaveLength(1)
  })

  it('dentro de una transacción VACUUM INTO falla y no deja .partial', () => {
    const { sqlite } = openSona()
    sqlite.exec('BEGIN')
    try {
      expect(() =>
        createBackup({
          sqlite,
          userDataDir: dir,
          appVersion: '0.1.0',
          migrationTag: '0000_init',
          now: NOW
        })
      ).toThrow()
    } finally {
      sqlite.exec('ROLLBACK')
    }
    expect(readdirSync(backups())).toEqual([])
  })
})

describe('listBackups, rotateBackups y removePartialBackups', () => {
  function touch(name: string, content = 'x'): void {
    mkdirSync(backups(), { recursive: true })
    writeFileSync(join(backups(), name), content)
  }

  it('sin carpeta de copias, no hay copias', () => {
    expect(listBackups(dir)).toEqual([])
    expect(rotateBackups(dir)).toEqual([])
    expect(removePartialBackups(dir)).toBe(0)
  })

  it('lista de la más reciente a la más antigua y rota dejando 3', () => {
    const names = [1, 4, 2, 3, 5].map((day) =>
      backupFileName(new Date(Date.UTC(2026, 0, day)), '0.1.0', '0000_init')
    )
    for (const name of names) touch(name)
    touch('mia.db')
    touch('sona-20260101-000000-v0.1.0-0000_init.db.partial')

    expect(listBackups(dir).map((b) => b.createdAt.getUTCDate())).toEqual([5, 4, 3, 2, 1])
    expect(rotateBackups(dir).sort()).toEqual([names[0], names[2]].sort())
    expect(listBackups(dir).map((b) => b.createdAt.getUTCDate())).toEqual([5, 4, 3])
    expect(existsSync(join(backups(), 'mia.db'))).toBe(true)

    expect(removePartialBackups(dir)).toBe(1)
    expect(readdirSync(backups()).some((name) => name.endsWith('.partial'))).toBe(false)
  })
})

describe('comprobaciones previas', () => {
  it('ensureFreeSpace exige 2 × (BD + WAL) + 50 MB', () => {
    writeFileSync(databasePath(dir), Buffer.alloc(1024 * 1024))
    writeFileSync(`${databasePath(dir)}-wal`, Buffer.alloc(512 * 1024))
    const required = requiredFreeBytes(dir)
    expect(required).toBe(3 * 1024 * 1024 + FREE_SPACE_MARGIN_BYTES)

    expect(ensureFreeSpace(dir, () => required)).toEqual({ measured: true })
    let error: unknown
    try {
      ensureFreeSpace(dir, () => required - 1)
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(StorageFailureError)
    expect((error as StorageFailureError).failure).toEqual({
      kind: 'disk-full',
      code: 'DISK_SPACE',
      requiredMb: 53
    })
  })

  it('ensureFreeSpace con el disco real funciona', () => {
    expect(ensureFreeSpace(dir)).toEqual({ measured: true })
  })

  it('ensureNotCorrupt acepta una BD sana y rechaza un quick_check distinto de ok', () => {
    const { sqlite } = openSona()
    expect(() => ensureNotCorrupt(sqlite)).not.toThrow()
    const damaged: RawSqlite = {
      exec: () => undefined,
      prepare: () => ({
        get: () => undefined,
        all: () => [{ quick_check: '*** in database main ***' }, { quick_check: 'Page 3 …' }],
        run: () => ({ changes: 0 })
      })
    }
    expect(() => ensureNotCorrupt(damaged)).toThrow(
      expect.objectContaining({ failure: { kind: 'corrupt', code: 'QUICK_CHECK' } })
    )
  })
})

describe('apartar y restaurar (D1, "Restaurar una copia")', () => {
  it('moveDatabaseToDamaged mueve los tres ficheros juntos y no pisa los anteriores', () => {
    for (const suffix of ['', '-wal', '-shm'])
      writeFileSync(`${databasePath(dir)}${suffix}`, `db${suffix}`)
    const moved = moveDatabaseToDamaged(dir, NOW)
    const damaged = join(backups(), DAMAGED_DIR_NAME)
    expect(moved).toEqual(
      ['', '-wal', '-shm'].map((suffix) => join(damaged, `sona-20261205-213000.db${suffix}`))
    )
    expect(existsSync(databasePath(dir))).toBe(false)
    expect(readFileSync(join(damaged, 'sona-20261205-213000.db-wal'), 'utf8')).toBe('db-wal')

    writeFileSync(databasePath(dir), 'otra')
    expect(moveDatabaseToDamaged(dir, NOW)).toEqual([join(damaged, 'sona-20261205-213000-2.db')])
  })

  it('restoreBackup aparta la BD dañada y pone la copia en su sitio', () => {
    const { sqlite } = openSona()
    const backup = createBackup({
      sqlite,
      userDataDir: dir,
      appVersion: '0.1.0',
      migrationTag: '0000_init',
      now: NOW
    })
    closeSona()
    writeFileSync(databasePath(dir), 'dañada')
    writeFileSync(`${databasePath(dir)}-wal`, 'wal de la dañada')

    restoreBackup(dir, backup, new Date(Date.UTC(2026, 11, 6)))
    expect(readSetting(databasePath(dir))).toBe('en-GB')
    expect(existsSync(`${databasePath(dir)}-wal`)).toBe(false)
    expect(existsSync(`${databasePath(dir)}.restoring`)).toBe(false)
    expect(existsSync(backup)).toBe(true)
    expect(readdirSync(join(backups(), DAMAGED_DIR_NAME)).sort()).toEqual([
      'sona-20261206-000000.db',
      'sona-20261206-000000.db-wal'
    ])
  })

  it('si la copia no se puede copiar, devuelve la BD apartada a su sitio', () => {
    writeFileSync(databasePath(dir), 'dañada')
    writeFileSync(`${databasePath(dir)}-wal`, 'wal')
    expect(() => restoreBackup(dir, join(dir, 'no-existe.db'), NOW)).toThrow()
    expect(readFileSync(databasePath(dir), 'utf8')).toBe('dañada')
    expect(readFileSync(`${databasePath(dir)}-wal`, 'utf8')).toBe('wal')
    expect(readdirSync(join(backups(), DAMAGED_DIR_NAME))).toEqual([])
  })
})

describe('apartar las copias de la BD anterior a previous/ (empezar con una BD vacía)', () => {
  const previous = (): string => join(backups(), PREVIOUS_DIR_NAME)
  const names = [1, 2, 3, 4].map((day) =>
    backupFileName(new Date(Date.UTC(2026, 10, day)), '0.1.0', '0000_init')
  )

  function writeBackups(): void {
    mkdirSync(backups(), { recursive: true })
    for (const name of names) writeFileSync(join(backups(), name), `copia ${name}`)
  }

  it('mueve (no copia) solo las copias con el patrón; lo demás se queda en backups/', () => {
    writeBackups()
    writeFileSync(join(backups(), 'mia.db'), 'de la autora')
    mkdirSync(join(backups(), DAMAGED_DIR_NAME))
    writeFileSync(join(backups(), DAMAGED_DIR_NAME, 'sona-20261101-000000.db'), 'dañada')

    const moved = moveBackupsToPrevious(dir)
    expect(moved.map((path) => path.slice(previous().length + 1)).sort()).toEqual([...names].sort())
    expect(readdirSync(previous()).sort()).toEqual([...names].sort())
    for (const name of names) {
      expect(readFileSync(join(previous(), name), 'utf8')).toBe(`copia ${name}`)
      expect(existsSync(join(backups(), name))).toBe(false)
    }
    expect(existsSync(join(backups(), 'mia.db'))).toBe(true)
    expect(readdirSync(join(backups(), DAMAGED_DIR_NAME))).toEqual(['sona-20261101-000000.db'])
    // "Restaurar copia…" ya no las ofrece, pero siguen contando como rastro.
    expect(listBackups(dir)).toEqual([])
    expect(hasPreviousDatabaseTraces(dir)).toBe(true)
  })

  it('sin copias no hace nada (ni crea previous/)', () => {
    expect(moveBackupsToPrevious(dir)).toEqual([])
    mkdirSync(backups())
    writeFileSync(join(backups(), 'mia.db'), 'de la autora')
    expect(moveBackupsToPrevious(dir)).toEqual([])
    expect(existsSync(previous())).toBe(false)
  })

  it('no pisa una copia que ya esté en previous/: le añade -2, -3…', () => {
    const name = names[0] ?? ''
    const stem = name.slice(0, -'.db'.length)
    mkdirSync(previous(), { recursive: true })
    writeFileSync(join(previous(), name), 'la de la primera vez')
    writeFileSync(join(previous(), `${stem}-2.db`), 'la de la segunda vez')
    mkdirSync(backups(), { recursive: true })
    writeFileSync(join(backups(), name), 'la de ahora')

    expect(moveBackupsToPrevious(dir)).toEqual([join(previous(), `${stem}-3.db`)])
    expect(readFileSync(join(previous(), name), 'utf8')).toBe('la de la primera vez')
    expect(readFileSync(join(previous(), `${stem}-2.db`), 'utf8')).toBe('la de la segunda vez')
    expect(readFileSync(join(previous(), `${stem}-3.db`), 'utf8')).toBe('la de ahora')
  })

  it('si una no se puede mover, devuelve las ya movidas a backups/ y lanza', () => {
    writeBackups()
    let calls = 0
    const rename = (from: string, to: string): void => {
      calls++
      if (calls === 3) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
      renameSync(from, to)
    }
    expect(() => moveBackupsToPrevious(dir, rename)).toThrow('EBUSY')
    expect(
      listBackups(dir)
        .map((b) => b.fileName)
        .sort()
    ).toEqual([...names].sort())
    expect(readdirSync(previous())).toEqual([])
  })

  it('si tampoco se pueden devolver, se quedan en previous/: ninguna se pierde', () => {
    writeBackups()
    let calls = 0
    const rename = (from: string, to: string): void => {
      calls++
      if (calls >= 3) throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
      renameSync(from, to)
    }
    expect(() => moveBackupsToPrevious(dir, rename)).toThrow('EPERM')
    const left = [...readdirSync(backups()), ...readdirSync(previous())].filter((n) =>
      n.endsWith('.db')
    )
    expect(left.sort()).toEqual([...names].sort())
  })

  it('la rotación posterior no toca previous/', () => {
    writeBackups()
    moveBackupsToPrevious(dir)
    const newer = [1, 2, 3, 4, 5].map((day) =>
      backupFileName(new Date(Date.UTC(2026, 11, day)), '0.2.0', '0001_x')
    )
    for (const name of newer) writeFileSync(join(backups(), name), 'copia nueva')

    expect(rotateBackups(dir).sort()).toEqual([newer[0], newer[1]].sort())
    expect(listBackups(dir)).toHaveLength(3)
    expect(readdirSync(previous()).sort()).toEqual([...names].sort())
  })
})

describe('copias periódicas y previous/ (ADR 0017 D2)', () => {
  const periodic = (): string => join(backups(), PERIODIC_DIR_NAME)
  const previous = (): string => join(backups(), PREVIOUS_DIR_NAME)
  const day = (n: number): Date => new Date(Date.UTC(2026, 10, n))

  function put(folder: string, name: string): string {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, name), 'copia')
    return name
  }

  it('createBackup con dir escribe la copia validada en esa carpeta', () => {
    const { sqlite } = openSona()
    const path = createBackup({
      sqlite,
      userDataDir: dir,
      appVersion: '0.4.0',
      migrationTag: '0000_init',
      dir: periodic(),
      now: NOW
    })
    expect(path).toBe(join(periodic(), backupFileName(NOW, '0.4.0', '0000_init')))
    expect(readSetting(path)).toBe('en-GB')
    expect(listBackups(dir)).toEqual([])
    expect(listPeriodicBackups(dir).map((b) => b.path)).toEqual([path])
  })

  it('rotateBackups solo rota backups/ y rotatePeriodicBackups solo periodic/', () => {
    const migration = [1, 2, 3, 4].map((n) =>
      put(backups(), backupFileName(day(n), '0.1.0', '0000_init'))
    )
    const periodics = [1, 2, 3, 4, 5].map((n) =>
      put(periodic(), backupFileName(day(n), '0.1.0', '0000_init'))
    )
    const kept = [1, 2, 3, 4, 5].map((n) =>
      put(previous(), backupFileName(day(n), '0.1.0', '0000_init'))
    )

    expect(rotateBackups(dir)).toEqual([migration[0]])
    expect(readdirSync(periodic())).toHaveLength(5)

    expect(rotatePeriodicBackups(dir).sort()).toEqual([periodics[0], periodics[1]].sort())
    expect(listPeriodicBackups(dir).map((b) => b.fileName)).toEqual([
      periodics[4],
      periodics[3],
      periodics[2]
    ])
    expect(listBackups(dir)).toHaveLength(3)
    expect(readdirSync(previous()).sort()).toEqual([...kept].sort())
  })

  it('parseBackupFileName quita el sufijo -<n> del tag solo si se pide', () => {
    const name = 'sona-20261205-213000-v0.3.0-0002_add_audio_takes-2.db'
    expect(parseBackupFileName(name)?.migrationTag).toBe('0002_add_audio_takes-2')
    expect(parseBackupFileName(name, { stripCopySuffix: true })).toMatchObject({
      appVersion: '0.3.0',
      migrationTag: '0002_add_audio_takes'
    })
  })

  it('listPreviousBackups lista también las renombradas con -2, -3…', () => {
    const base = backupFileName(day(1), '0.1.0', '0000_init')
    put(previous(), base)
    put(previous(), base.replace(/\.db$/, '-2.db'))
    put(previous(), 'sona-20261101-000000.db') // como las de damaged/: no es una copia
    expect(listPreviousBackups(dir).map((b) => b.migrationTag)).toEqual(['0000_init', '0000_init'])
  })

  it('listRecoveryBackups junta migración y periódicas (sin previous/), más reciente primero', () => {
    const m = put(backups(), backupFileName(day(2), '0.1.0', '0000_init'))
    const p = put(periodic(), backupFileName(day(3), '0.1.0', '0000_init'))
    const p2 = put(periodic(), backupFileName(day(1), '0.1.0', '0000_init'))
    put(previous(), backupFileName(day(9), '0.1.0', '0000_init'))
    expect(listRecoveryBackups(dir).map((b) => b.fileName)).toEqual([p, m, p2])
  })

  it('removePartialBackups limpia también periodic/ y previous/', () => {
    const name = `${backupFileName(NOW, '0.1.0', '0000_init')}.partial`
    put(backups(), name)
    put(periodic(), name)
    put(previous(), name)
    put(previous(), 'otra.partial')
    expect(removePartialBackups(dir)).toBe(3)
    expect(readdirSync(periodic())).toEqual([])
    expect(readdirSync(previous())).toEqual(['otra.partial'])
  })

  it('una copia periódica cuenta como rastro de una BD anterior', () => {
    expect(hasPreviousDatabaseTraces(dir)).toBe(false)
    put(periodic(), backupFileName(NOW, '0.1.0', '0000_init'))
    expect(hasPreviousDatabaseTraces(dir)).toBe(true)
  })

  it('moveBackupsToPrevious aparta también las periódicas, sin pisar ninguna', () => {
    const same = backupFileName(day(1), '0.1.0', '0000_init')
    put(backups(), same)
    put(periodic(), same)
    const other = put(periodic(), backupFileName(day(2), '0.1.0', '0000_init'))
    const moved = moveBackupsToPrevious(dir)
    expect(moved).toHaveLength(3)
    expect(readdirSync(previous()).sort()).toEqual(
      [same, same.replace(/\.db$/, '-2.db'), other].sort()
    )
    expect(listBackups(dir)).toEqual([])
    expect(listPeriodicBackups(dir)).toEqual([])
  })

  it('requiredRestoreBytes = sona.db + -wal + copia + 50 MB', () => {
    writeFileSync(databasePath(dir), Buffer.alloc(1000))
    writeFileSync(`${databasePath(dir)}-wal`, Buffer.alloc(200))
    expect(requiredRestoreBytes(dir, 3000)).toBe(4200 + FREE_SPACE_MARGIN_BYTES)
  })

  it('ensureFreeSpace acepta otra cantidad requerida', () => {
    expect(() => ensureFreeSpace(dir, () => 100, 101)).toThrow(StorageFailureError)
    expect(ensureFreeSpace(dir, () => 101, 101)).toEqual({ measured: true })
  })
})
