import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  DAMAGED_DIR_NAME,
  databasePath,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME
} from '../../db/backup'
import { MIGRATIONS_TABLE } from '../../db/migrator'
import { restoreMarkerPath } from '../../db/pendingRestore'
import { openMigratedDatabase, SOURCE_MIGRATIONS_FOLDER } from '../../db/testDatabase'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createBackupsHandlers, type BackupsHandlersDeps } from './backups'

const strict = { validateOutput: true } as const
const NOW = new Date(Date.UTC(2026, 11, 7, 10, 0, 0))

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-backups-ipc-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const backups = (): string => join(dir, BACKUPS_DIR_NAME)
const sub = (name: string): string => join(backups(), name)

function realBackup(folder: string, fileName: string, futureMigration = false): string {
  mkdirSync(folder, { recursive: true })
  const connection = openMigratedDatabase(join(folder, fileName))
  if (futureMigration) {
    connection.sqlite
      .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
      .run('futura', Number.MAX_SAFE_INTEGER)
  }
  connection.close()
  return fileName
}

function setup(overrides: Partial<BackupsHandlersDeps> = {}) {
  const restartApp = vi.fn()
  const openPath = vi.fn(() => Promise.resolve(''))
  const scheduled: (() => void)[] = []
  const handlers = failingHandlers(
    createBackupsHandlers({
      userDataDir: dir,
      migrationsFolder: SOURCE_MIGRATIONS_FOLDER,
      restartApp,
      openPath,
      now: () => NOW,
      schedule: (task) => scheduled.push(task),
      ...overrides
    })
  )
  return { handlers, restartApp, openPath, scheduled }
}

function expectNoPath(result: unknown): void {
  const text = JSON.stringify(result)
  expect(text).not.toContain(dir.replaceAll('\\', '\\\\'))
  expect(text).not.toContain(tmpdir().replaceAll('\\', '\\\\'))
}

const d = (day: number): Date => new Date(Date.UTC(2026, 11, day, 9, 0, 0))

describe('backups:list (ADR 0017 D5)', () => {
  it('sin copias devuelve una lista vacía', async () => {
    const { handlers } = setup()
    expect(await dispatch('backups:list', [], handlers, strict)).toEqual({
      ok: true,
      value: { backups: [] }
    })
  })

  it('devuelve los tres tipos juntos, más reciente primero, sin rutas', async () => {
    const migration = realBackup(backups(), backupFileName(d(1), '0.1.0', '0000_init'))
    const periodic = realBackup(sub(PERIODIC_DIR_NAME), backupFileName(d(5), '0.2.0', '0000_init'))
    const previous = backupFileName(d(3), '0.9.0', '0009_future')
    mkdirSync(sub(PREVIOUS_DIR_NAME))
    writeFileSync(join(sub(PREVIOUS_DIR_NAME), previous), 'x')
    mkdirSync(sub(DAMAGED_DIR_NAME))
    writeFileSync(join(sub(DAMAGED_DIR_NAME), migration), 'dañada')

    const { handlers } = setup()
    const result = await dispatch('backups:list', [], handlers, strict)
    if (!result.ok) throw new Error(result.error.code)
    expect(
      result.value.backups.map(({ id, kind, restorable }) => ({ id, kind, restorable }))
    ).toEqual([
      { id: `periodic/${periodic}`, kind: 'periodic', restorable: true },
      { id: `previous/${previous}`, kind: 'previous', restorable: false },
      { id: `migration/${migration}`, kind: 'migration', restorable: true }
    ])
    expect(result.value.backups[0]).toMatchObject({
      createdAt: '2026-12-05T09:00:00.000Z',
      appVersion: '0.2.0',
      schemaTag: '0000_init'
    })
    expect(result.value.backups[0]?.sizeBytes).toBeGreaterThan(0)
    expectNoPath(result)
  })

  it('si no se puede leer la carpeta: FILE_ACCESS_DENIED sin la ruta', async () => {
    mkdirSync(backups())
    writeFileSync(sub(PERIODIC_DIR_NAME), 'no es una carpeta')
    const { handlers } = setup()
    const result = await dispatch('backups:list', [], handlers, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'FILE_ACCESS_DENIED' } })
    expectNoPath(result)
  })

  it('rechaza cualquier argumento', async () => {
    const { handlers } = setup()
    expect(await dispatch('backups:list', [{ dir: 'C:/' }], handlers, strict)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' }
    })
  })
})

describe('backups:restore (ADR 0017 D3 y D4)', () => {
  let id: string

  beforeEach(() => {
    const connection = openMigratedDatabase(databasePath(dir))
    connection.close()
    id = `periodic/${realBackup(sub(PERIODIC_DIR_NAME), backupFileName(d(1), '0.1.0', '0000_init'))}`
  })

  it('valida, escribe el marcador y reinicia después de responder', async () => {
    const { handlers, restartApp, scheduled } = setup()
    const result = await dispatch('backups:restore', [{ id }], handlers, strict)
    expect(result).toEqual({ ok: true, value: { restarting: true } })
    expect(JSON.parse(readFileSync(restoreMarkerPath(dir), 'utf8'))).toEqual({
      version: 1,
      id,
      requestedAt: NOW.toISOString()
    })
    // Aún no: se programa para después de responder.
    expect(restartApp).not.toHaveBeenCalled()
    expect(scheduled).toHaveLength(1)
    scheduled[0]?.()
    expect(restartApp).toHaveBeenCalledOnce()
  })

  it('por defecto programa el reinicio con setImmediate', async () => {
    const restartApp = vi.fn()
    const handlers = failingHandlers(
      createBackupsHandlers({
        userDataDir: dir,
        migrationsFolder: SOURCE_MIGRATIONS_FOLDER,
        restartApp,
        openPath: () => Promise.resolve('')
      })
    )
    await dispatch('backups:restore', [{ id }], handlers, strict)
    expect(restartApp).not.toHaveBeenCalled()
    await new Promise((resolve) => setImmediate(resolve))
    expect(restartApp).toHaveBeenCalledOnce()
  })

  it('una segunda petición con el reinicio en marcha: RESTORE_ALREADY_PENDING sin details ni hacer nada', async () => {
    const { handlers, scheduled } = setup()
    await dispatch('backups:restore', [{ id }], handlers, strict)
    rmSync(restoreMarkerPath(dir))
    const second = await dispatch('backups:restore', [{ id }], handlers, strict)
    expect(second).toEqual({
      ok: false,
      error: { code: 'RESTORE_ALREADY_PENDING', message: 'Ya hay una restauración pendiente' }
    })
    expect(existsSync(restoreMarkerPath(dir))).toBe(false)
    expect(scheduled).toHaveLength(1)
  })

  it.each([
    ['un id que no está en la lista', () => 'periodic/sona-20990101-000000-v1-0000_init.db'],
    ['un tipo que no existe (damaged)', () => id.replace('periodic/', 'damaged/')],
    ['con ..', () => 'periodic/../../sona.db'],
    ['una ruta absoluta', () => databasePath(dir)],
    ['la ruta absoluta de la copia', () => join(backups(), id)]
  ])('NOT_FOUND con %s, sin marcador ni reinicio', async (_label, badId) => {
    const { handlers, scheduled } = setup()
    const result = await dispatch('backups:restore', [{ id: badId() }], handlers, strict)
    expect(result).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Copia no encontrada' }
    })
    expect(existsSync(restoreMarkerPath(dir))).toBe(false)
    expect(scheduled).toEqual([])
  })

  it('BACKUP_INVALID si la copia no es una BD válida', async () => {
    const name = backupFileName(d(2), '0.1.0', '0000_init')
    writeFileSync(join(sub(PERIODIC_DIR_NAME), name), 'no es SQLite '.repeat(100))
    const { handlers, scheduled } = setup()
    const result = await dispatch('backups:restore', [{ id: `periodic/${name}` }], handlers, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'BACKUP_INVALID' } })
    expect(existsSync(restoreMarkerPath(dir))).toBe(false)
    expect(scheduled).toEqual([])
  })

  it('BACKUP_NEWER_VERSION si la copia es de una versión más nueva', async () => {
    const name = realBackup(
      sub(PREVIOUS_DIR_NAME),
      backupFileName(d(2), '0.9.0', '0000_init'),
      true
    )
    const { handlers } = setup()
    const result = await dispatch('backups:restore', [{ id: `previous/${name}` }], handlers, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'BACKUP_NEWER_VERSION' } })
    expect(existsSync(restoreMarkerPath(dir))).toBe(false)
  })

  it('DISK_FULL con los MB necesarios', async () => {
    const { handlers } = setup({ readFreeSpace: () => 1024 })
    const result = await dispatch('backups:restore', [{ id }], handlers, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'DISK_FULL' } })
    if (result.ok || result.error.code !== 'DISK_FULL') throw new Error('se esperaba DISK_FULL')
    expect(result.error.details.requiredMb).toBeGreaterThanOrEqual(50)
    expect(existsSync(restoreMarkerPath(dir))).toBe(false)
  })

  it('si no se puede medir el espacio, no bloquea', async () => {
    const { handlers } = setup({
      readFreeSpace: () => {
        throw new Error('statfs')
      }
    })
    expect(await dispatch('backups:restore', [{ id }], handlers, strict)).toMatchObject({
      ok: true
    })
  })

  it('FILE_ACCESS_DENIED si no se puede escribir el marcador, sin reiniciar', async () => {
    mkdirSync(restoreMarkerPath(dir)) // el rename del marcador falla
    const { handlers, scheduled } = setup()
    const result = await dispatch('backups:restore', [{ id }], handlers, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'FILE_ACCESS_DENIED' } })
    expect(scheduled).toEqual([])
    expectNoPath(result)
    // Y se puede volver a intentar (no queda un reinicio "en marcha").
    rmSync(restoreMarkerPath(dir), { recursive: true })
    expect(await dispatch('backups:restore', [{ id }], handlers, strict)).toMatchObject({
      ok: true
    })
  })

  it.each([
    [undefined],
    [{}],
    [{ id: '' }],
    [{ id: 'x'.repeat(201) }],
    [{ id: 'periodic/x.db', path: 'C:/Users/x/sona.db' }]
  ])('INVALID_INPUT con %j', async (input) => {
    const { handlers, scheduled } = setup()
    const args = input === undefined ? [] : [input]
    expect(await dispatch('backups:restore', args, handlers, strict)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' }
    })
    expect(scheduled).toEqual([])
  })
})

describe('backups:openFolder (ADR 0017 D4)', () => {
  it('crea y abre solo userData/backups', async () => {
    const { handlers, openPath } = setup()
    expect(await dispatch('backups:openFolder', [], handlers, strict)).toEqual({
      ok: true,
      value: null
    })
    expect(openPath).toHaveBeenCalledExactlyOnceWith(backups())
    expect(existsSync(backups())).toBe(true)
  })

  it('si el sistema devuelve un error: OPEN_FOLDER_FAILED sin su texto', async () => {
    const { handlers } = setup({
      openPath: () => Promise.resolve(`No se encuentra ${join(dir, BACKUPS_DIR_NAME)}`)
    })
    const result = await dispatch('backups:openFolder', [], handlers, strict)
    expect(result).toEqual({
      ok: false,
      error: { code: 'OPEN_FOLDER_FAILED', message: 'No se pudo abrir la carpeta de copias' }
    })
  })

  it('si openPath lanza o no se puede crear la carpeta: OPEN_FOLDER_FAILED', async () => {
    const throwing = setup({ openPath: () => Promise.reject(new Error('boom')) })
    expect(await dispatch('backups:openFolder', [], throwing.handlers, strict)).toMatchObject({
      ok: false,
      error: { code: 'OPEN_FOLDER_FAILED' }
    })
    rmSync(backups(), { recursive: true, force: true })
    writeFileSync(backups(), 'un fichero donde debería ir la carpeta')
    const { handlers, openPath } = setup()
    expect(await dispatch('backups:openFolder', [], handlers, strict)).toMatchObject({
      ok: false,
      error: { code: 'OPEN_FOLDER_FAILED' }
    })
    expect(openPath).not.toHaveBeenCalled()
  })

  it('rechaza cualquier argumento (no se puede abrir otra carpeta)', async () => {
    const { handlers, openPath } = setup()
    expect(
      await dispatch('backups:openFolder', [{ path: 'C:/Windows' }], handlers, strict)
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(openPath).not.toHaveBeenCalled()
  })
})
