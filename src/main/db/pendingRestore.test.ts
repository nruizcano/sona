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
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  databasePath,
  listPreviousBackups,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME
} from './backup'
import { openReadonlyDatabase } from './client'
import { MIGRATIONS_TABLE } from './migrator'
import {
  applyPendingRestore,
  parseRestoreMarker,
  removeRestoreLeftovers,
  RESTORE_MARKER_FILE_NAME,
  restoreMarkerPath,
  writeRestoreMarker,
  type ApplyPendingRestoreOptions
} from './pendingRestore'
import {
  LATEST_MIGRATION_TAG,
  openMigratedDatabase,
  SOURCE_MIGRATIONS_FOLDER
} from './testDatabase'

let dir: string
const logger = { info: vi.fn(), warn: vi.fn() }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-restore-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const NOW = new Date(Date.UTC(2026, 11, 7, 10, 0, 0))
const BACKUP_DATE = new Date(Date.UTC(2026, 11, 1, 9, 15, 0))
const periodic = (): string => join(dir, BACKUPS_DIR_NAME, PERIODIC_DIR_NAME)
const marker = (): string => restoreMarkerPath(dir)

/** Crea una BD migrada en `path` con `ui.locale = value`. */
function createDatabase(path: string, value: string, futureMigration = false): string {
  mkdirSync(join(path, '..'), { recursive: true })
  const connection = openMigratedDatabase(path)
  connection.sqlite
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('ui.locale', ?, '2026-12-01')")
    .run(value)
  if (futureMigration) {
    connection.sqlite
      .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
      .run('futura', Number.MAX_SAFE_INTEGER)
  }
  connection.close()
  return path
}

function locale(path: string): string | undefined {
  const connection = openReadonlyDatabase(path)
  try {
    const row = connection.sqlite
      .prepare("SELECT value FROM settings WHERE key = 'ui.locale'")
      .get() as { value: string } | undefined
    return row?.value
  } finally {
    connection.close()
  }
}

/** sona.db con 'actual' y una copia periódica con 'copia'. Devuelve el id de la copia. */
function setup(futureBackup = false): string {
  createDatabase(databasePath(dir), 'actual')
  const name = backupFileName(BACKUP_DATE, '0.1.0', '0000_init')
  createDatabase(join(periodic(), name), 'copia', futureBackup)
  return `periodic/${name}`
}

function apply(overrides: Partial<ApplyPendingRestoreOptions> = {}) {
  return applyPendingRestore({
    userDataDir: dir,
    migrationsFolder: SOURCE_MIGRATIONS_FOLDER,
    appVersion: '1.2.3',
    now: NOW,
    logger,
    ...overrides
  })
}

function expectUntouched(): void {
  expect(locale(databasePath(dir))).toBe('actual')
  expect(existsSync(`${databasePath(dir)}.restoring`)).toBe(false)
}

function expectNoPathInLogs(): void {
  const logged = JSON.stringify([logger.warn.mock.calls, logger.info.mock.calls])
  expect(logged).not.toContain(dir.replaceAll('\\', '\\\\'))
  expect(logged).not.toContain('sona-2026')
}

describe('marcador de restauración (ADR 0017 D3)', () => {
  it('se escribe de forma atómica con versión, id y fecha', () => {
    writeRestoreMarker(dir, 'periodic/x.db', NOW)
    expect(readdirSync(dir)).toEqual([RESTORE_MARKER_FILE_NAME])
    expect(JSON.parse(readFileSync(marker(), 'utf8'))).toEqual({
      version: 1,
      id: 'periodic/x.db',
      requestedAt: '2026-12-07T10:00:00.000Z'
    })
  })

  it('si no se puede escribir, lanza y no deja el .tmp', () => {
    mkdirSync(marker()) // una carpeta con el nombre del marcador: el rename falla
    expect(() => {
      writeRestoreMarker(dir, 'periodic/x.db', NOW)
    }).toThrow()
    expect(existsSync(`${marker()}.tmp`)).toBe(false)
  })

  it.each([
    ['JSON roto', '{'],
    ['no es un objeto', '"periodic/x.db"'],
    ['versión desconocida', JSON.stringify({ version: 2, id: 'a', requestedAt: 'x' })],
    ['sin id', JSON.stringify({ version: 1, requestedAt: 'x' })],
    ['id vacío', JSON.stringify({ version: 1, id: '', requestedAt: 'x' })],
    ['id demasiado largo', JSON.stringify({ version: 1, id: 'x'.repeat(201), requestedAt: 'x' })],
    ['sin fecha', JSON.stringify({ version: 1, id: 'a' })]
  ])('parseRestoreMarker rechaza %s', (_label, text) => {
    expect(parseRestoreMarker(text)).toBeNull()
  })

  it('removeRestoreLeftovers borra sona.db.restoring y el .tmp del marcador', () => {
    writeFileSync(`${databasePath(dir)}.restoring`, 'x')
    writeFileSync(`${marker()}.tmp`, 'x')
    writeFileSync(databasePath(dir), 'x')
    removeRestoreLeftovers(dir)
    expect(readdirSync(dir)).toEqual(['sona.db'])
  })
})

describe('applyPendingRestore (ADR 0017 D3, al arrancar)', () => {
  it('sin marcador no hace nada', () => {
    setup()
    expect(apply()).toBeNull()
    expectUntouched()
  })

  it('restaura la copia y guarda la BD actual, validada, en previous/', () => {
    const id = setup()
    writeFileSync(`${databasePath(dir)}-wal`, 'wal viejo')
    writeFileSync(`${databasePath(dir)}-shm`, 'shm viejo')
    writeRestoreMarker(dir, id, NOW)

    expect(apply()).toEqual({ status: 'restored', backupCreatedAt: BACKUP_DATE })
    expect(existsSync(marker())).toBe(false)
    // Antes de abrir la BD restaurada (abrirla en WAL vuelve a crear -wal/-shm).
    expect(existsSync(`${databasePath(dir)}-wal`)).toBe(false)
    expect(existsSync(`${databasePath(dir)}-shm`)).toBe(false)
    expect(existsSync(`${databasePath(dir)}.restoring`)).toBe(false)
    expect(locale(databasePath(dir))).toBe('copia')

    const previous = listPreviousBackups(dir)
    expect(previous.map((b) => b.fileName)).toEqual([
      backupFileName(NOW, '1.2.3', LATEST_MIGRATION_TAG)
    ])
    expect(locale(previous[0]?.path ?? '')).toBe('actual')
    // La copia elegida sigue en su sitio.
    expect(locale(join(periodic(), backupFileName(BACKUP_DATE, '0.1.0', '0000_init')))).toBe(
      'copia'
    )
    expectNoPathInLogs()
  })

  it('se puede deshacer restaurando la copia "Guardada aparte"', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    apply()
    const [saved] = listPreviousBackups(dir)
    writeRestoreMarker(dir, `previous/${saved?.fileName ?? ''}`, NOW)
    expect(apply({ now: new Date(NOW.getTime() + 60_000) })).toMatchObject({ status: 'restored' })
    expect(locale(databasePath(dir))).toBe('actual')
    expect(listPreviousBackups(dir)).toHaveLength(2)
  })

  it('sin sona.db restaura igual (no hay nada que guardar)', () => {
    const id = setup()
    rmSync(databasePath(dir))
    writeRestoreMarker(dir, id, NOW)
    expect(apply()).toMatchObject({ status: 'restored' })
    expect(locale(databasePath(dir))).toBe('copia')
    expect(existsSync(join(dir, BACKUPS_DIR_NAME, PREVIOUS_DIR_NAME))).toBe(false)
  })

  it.each([
    ['ilegible', () => '{roto', 'INVALID_MARKER'],
    [
      'de una versión desconocida',
      () => JSON.stringify({ version: 99, id: 'x', requestedAt: 'y' }),
      'INVALID_MARKER'
    ],
    [
      'con un id que no está en la lista',
      () => JSON.stringify({ version: 1, id: 'periodic/otra.db', requestedAt: 'y' }),
      'NOT_FOUND'
    ],
    [
      'con .. en el id',
      () => JSON.stringify({ version: 1, id: '../sona.db', requestedAt: 'y' }),
      'NOT_FOUND'
    ],
    [
      'con una ruta absoluta',
      () => JSON.stringify({ version: 1, id: databasePath(dir), requestedAt: 'y' }),
      'NOT_FOUND'
    ]
  ])('marcador %s: failed sin tocar nada y el marcador se borra', (_label, content, code) => {
    setup()
    writeFileSync(marker(), content())
    expect(apply()).toEqual({ status: 'failed', code })
    expect(existsSync(marker())).toBe(false)
    expectUntouched()
    expect(existsSync(join(dir, BACKUPS_DIR_NAME, PREVIOUS_DIR_NAME))).toBe(false)
  })

  it('una copia que ya no es válida: BACKUP_INVALID', () => {
    const id = setup()
    writeFileSync(join(dir, BACKUPS_DIR_NAME, id), 'ya no es SQLite '.repeat(100))
    writeRestoreMarker(dir, id, NOW)
    expect(apply()).toEqual({ status: 'failed', code: 'BACKUP_INVALID' })
    expectUntouched()
  })

  it('una copia de una versión más nueva: BACKUP_NEWER_VERSION', () => {
    const id = setup(true)
    writeRestoreMarker(dir, id, NOW)
    expect(apply()).toEqual({ status: 'failed', code: 'BACKUP_NEWER_VERSION' })
    expectUntouched()
  })

  it('sin espacio libre: DISK_SPACE', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    expect(apply({ readFreeSpace: () => 1024 })).toEqual({ status: 'failed', code: 'DISK_SPACE' })
    expectUntouched()
  })

  it('si el marcador no se puede borrar, no restaura (nunca un bucle)', () => {
    setup()
    mkdirSync(marker()) // rmSync sin recursive no borra una carpeta
    const result = apply()
    expect(result).toMatchObject({ status: 'failed' })
    expectUntouched()
    expect(logger.warn).toHaveBeenCalledWith(
      'db: no se pudo borrar el marcador de restauración; no se restaura',
      expect.anything()
    )
  })

  it('el marcador se borra antes de nada: aunque falle, el siguiente arranque no reintenta', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    const createBackup = vi.fn(() => {
      throw new Error('fallo de prueba')
    })
    expect(apply({ createBackup })).toEqual({ status: 'failed', code: 'Error' })
    expect(apply({ createBackup })).toBeNull()
    expect(createBackup).toHaveBeenCalledOnce()
  })

  it('si falla la copia de la BD actual, no se toca nada', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    expect(
      apply({
        createBackup: () => {
          throw Object.assign(new Error('disk I/O error'), { code: 'SQLITE_IOERR' })
        }
      })
    ).toEqual({ status: 'failed', code: 'SQLITE_IOERR' })
    expectUntouched()
  })

  it('si falla la copia a sona.db.restoring, la borra y no toca sona.db', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    const result = apply({
      fileOps: {
        copyFile: (_from, to) => {
          writeFileSync(to, 'a medias')
          throw Object.assign(new Error(`ENOSPC: copyfile '${to}'`), {
            code: 'ENOSPC',
            syscall: 'copyfile',
            path: to
          })
        }
      }
    })
    expect(result).toEqual({ status: 'failed', code: 'ENOSPC' })
    expectUntouched()
    // La copia de la BD actual sí se hizo (y se conserva).
    expect(listPreviousBackups(dir)).toHaveLength(1)
    expectNoPathInLogs()
  })

  it('si falla el renombrado, sona.db sigue siendo la de antes y no queda .restoring', () => {
    const id = setup()
    writeRestoreMarker(dir, id, NOW)
    const result = apply({
      fileOps: {
        rename: () => {
          throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM', syscall: 'rename' })
        }
      }
    })
    expect(result).toEqual({ status: 'failed', code: 'EPERM' })
    expectUntouched()
  })

  it('el WAL se borra antes de sustituir la BD', () => {
    const id = setup()
    writeFileSync(`${databasePath(dir)}-wal`, 'wal viejo')
    writeRestoreMarker(dir, id, NOW)
    const order: string[] = []
    apply({
      fileOps: {
        remove: (path) => {
          order.push(`remove ${path.slice(dir.length + 1)}`)
          rmSync(path, { force: true })
        },
        rename: (from, to) => {
          order.push(`rename ${from.slice(dir.length + 1)} → ${to.slice(dir.length + 1)}`)
          rmSync(to, { force: true })
          writeFileSync(to, readFileSync(from))
          rmSync(from)
        }
      }
    })
    expect(order.slice(-3)).toEqual([
      'remove sona.db-wal',
      'remove sona.db-shm',
      'rename sona.db.restoring → sona.db'
    ])
  })
})
