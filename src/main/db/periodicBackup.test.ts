import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  DAMAGED_DIR_NAME,
  databasePath,
  listBackups,
  listPeriodicBackups,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME
} from './backup'
import type { DatabaseConnection, RawSqlite } from './client'
import {
  isPeriodicBackupDue,
  PERIODIC_BACKUP_INTERVAL_MS,
  runPeriodicBackup
} from './periodicBackup'
import { openMigratedDatabase } from './testDatabase'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(Date.UTC(2026, 11, 7, 9, 15, 0))
const ago = (ms: number): Date => new Date(NOW.getTime() - ms)

let dir: string
let connection: DatabaseConnection | undefined
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-periodic-'))
})
afterEach(() => {
  connection?.close()
  connection = undefined
  rmSync(dir, { recursive: true, force: true })
})

function openSona(): DatabaseConnection {
  connection = openMigratedDatabase(databasePath(dir))
  return connection
}

const periodic = (): string => join(dir, BACKUPS_DIR_NAME, PERIODIC_DIR_NAME)

function writePeriodic(date: Date): string {
  mkdirSync(periodic(), { recursive: true })
  const name = backupFileName(date, '0.1.0', '0000_init')
  writeFileSync(join(periodic(), name), 'copia periódica')
  return name
}

function run(overrides: Partial<Parameters<typeof runPeriodicBackup>[0]> = {}) {
  const sqlite = overrides.sqlite ?? openSona().sqlite
  return runPeriodicBackup({
    sqlite,
    userDataDir: dir,
    appVersion: '1.2.3',
    migrationTag: '0000_init',
    now: NOW,
    logger,
    ...overrides
  })
}

/** La conexión real, salvo `PRAGMA quick_check`, que responde que la BD está dañada. */
function corruptCheck(real: RawSqlite): RawSqlite {
  return {
    exec: (sql) => {
      real.exec(sql)
    },
    prepare: (sql) =>
      sql === 'PRAGMA quick_check'
        ? {
            get: () => ({ quick_check: 'row 3 missing from index' }),
            all: () => [{ quick_check: 'row 3 missing from index' }],
            run: () => ({ changes: 0 })
          }
        : real.prepare(sql)
  }
}

describe('isPeriodicBackupDue (ADR 0017 D1)', () => {
  it.each([
    ['sin ninguna copia periódica', null, true],
    ['la más reciente es de hace 6 días y 23 h', ago(7 * DAY - 60 * 60 * 1000), false],
    ['la más reciente es de hace justo 7 días', ago(PERIODIC_BACKUP_INTERVAL_MS), true],
    ['la más reciente es de hace 30 días', ago(30 * DAY), true],
    ['la más reciente es de ahora mismo', NOW, false],
    ['la más reciente está 12 h en el futuro (tolerado)', ago(-DAY / 2), false],
    ['la más reciente está justo 1 día en el futuro', ago(-DAY), false],
    ['la más reciente está 2 días en el futuro (reloj cambiado)', ago(-2 * DAY), true]
  ])('%s → %s', (_label, latest, expected) => {
    expect(isPeriodicBackupDue(latest, NOW)).toBe(expected)
  })
})

describe('runPeriodicBackup (ADR 0017 D1)', () => {
  it('sin copias periódicas hace una en backups/periodic/ con el tag recibido', () => {
    const path = run()
    expect(path).not.toBeNull()
    expect(listPeriodicBackups(dir).map((b) => b.fileName)).toEqual([
      backupFileName(NOW, '1.2.3', '0000_init')
    ])
    // No es una copia de migración.
    expect(listBackups(dir)).toEqual([])
    expect(logger.info).toHaveBeenCalledWith('db: copia periódica hecha', {
      ms: expect.any(Number) as number
    })
  })

  it('si la última es de hace menos de 7 días no hace nada', () => {
    const recent = writePeriodic(ago(3 * DAY))
    expect(run()).toBeNull()
    expect(readdirSync(periodic())).toEqual([recent])
  })

  it('con una de hace más de 7 días hace una nueva y deja solo las 3 más recientes', () => {
    const old = [40, 30, 20, 10].map((days) => writePeriodic(ago(days * DAY)))
    run()
    expect(listPeriodicBackups(dir).map((b) => b.fileName)).toEqual([
      backupFileName(NOW, '1.2.3', '0000_init'),
      old[3],
      old[2]
    ])
  })

  it('la rotación no toca las de migración, previous/, damaged/ ni ficheros ajenos', () => {
    const backups = join(dir, BACKUPS_DIR_NAME)
    const migration = [1, 2, 3, 4].map((day) =>
      backupFileName(new Date(Date.UTC(2025, 0, day)), '0.1.0', '0000_init')
    )
    mkdirSync(join(backups, PREVIOUS_DIR_NAME), { recursive: true })
    mkdirSync(join(backups, DAMAGED_DIR_NAME), { recursive: true })
    for (const name of migration) writeFileSync(join(backups, name), 'migración')
    for (const name of migration) writeFileSync(join(backups, PREVIOUS_DIR_NAME, name), 'aparte')
    writeFileSync(join(backups, DAMAGED_DIR_NAME, migration[0] ?? ''), 'dañada')
    for (const days of [50, 40, 30, 20]) writePeriodic(ago(days * DAY))
    writeFileSync(join(periodic(), 'mia.db'), 'de la autora')

    run()
    expect(listPeriodicBackups(dir)).toHaveLength(3)
    expect(
      readdirSync(backups)
        .filter((name) => name.endsWith('.db'))
        .sort()
    ).toEqual([...migration].sort())
    expect(readdirSync(join(backups, PREVIOUS_DIR_NAME)).sort()).toEqual([...migration].sort())
    expect(existsSync(join(backups, DAMAGED_DIR_NAME, migration[0] ?? ''))).toBe(true)
    expect(existsSync(join(periodic(), 'mia.db'))).toBe(true)
  })

  it('sin espacio libre avisa y no copia ni rota', () => {
    const old = [40, 30, 20, 10].map((days) => writePeriodic(ago(days * DAY)))
    expect(run({ readFreeSpace: () => 1024 })).toBeNull()
    expect(readdirSync(periodic()).sort()).toEqual([...old].sort())
    expect(logger.warn).toHaveBeenCalledWith(
      'db: no hay espacio para la copia periódica; se salta',
      { requiredMb: expect.any(Number) as number }
    )
  })

  it('si quick_check falla registra un error y no copia ni rota', () => {
    const old = [40, 30, 20, 10].map((days) => writePeriodic(ago(days * DAY)))
    expect(run({ sqlite: corruptCheck(openSona().sqlite) })).toBeNull()
    expect(readdirSync(periodic()).sort()).toEqual([...old].sort())
    expect(logger.error).toHaveBeenCalledWith(
      'db: quick_check falla; no se hace la copia periódica'
    )
  })

  it('si la copia falla avisa sin la ruta, no rota y no lanza', () => {
    const old = [40, 30, 20, 10].map((days) => writePeriodic(ago(days * DAY)))
    const result = run({
      createBackup: () => {
        throw Object.assign(new Error(`EPERM: open '${join(dir, 'x')}'`), {
          code: 'EPERM',
          syscall: 'open',
          path: join(dir, 'x')
        })
      }
    })
    expect(result).toBeNull()
    expect(readdirSync(periodic()).sort()).toEqual([...old].sort())
    expect(logger.warn).toHaveBeenCalledWith('db: no se pudo hacer la copia periódica', {
      code: 'EPERM',
      message: 'open'
    })
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(dir.replaceAll('\\', '\\\\'))
  })

  it('si no se puede leer periodic/ avisa y no lanza', () => {
    mkdirSync(join(dir, BACKUPS_DIR_NAME), { recursive: true })
    // Un fichero donde debería haber una carpeta: readdir da ENOTDIR.
    writeFileSync(periodic(), 'no es una carpeta')
    expect(run()).toBeNull()
    expect(logger.warn).toHaveBeenCalledWith(
      'db: no se pudo hacer la copia periódica',
      expect.objectContaining({ code: 'ENOTDIR' })
    )
  })
})
