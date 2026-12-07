import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '@shared/i18n/locales'
import { createMainI18n } from '../i18n/index'
import { createMemorySettingsStore } from '../settings/store'
import { parseBackupFileName, type BackupInfo } from './backup'
import type { DatabaseConnection } from './client'
import type { StorageFailure } from './failure'
import {
  runStorageRecovery,
  type StorageMessageBoxOptions,
  type StorageRecoveryDeps
} from './failureDialog'
import type { StorageReady, StorageRuntime } from './startup'

const USER_DATA = 'C:/datos/sona'

function backup(fileName: string): BackupInfo {
  const info = parseBackupFileName(fileName)
  if (!info) throw new Error(fileName)
  return { ...info, path: `${USER_DATA}/backups/${fileName}` }
}

const NEWEST = backup('sona-20261205-120000-v0.3.0-0002_x.db')
const OLDER = backup('sona-20261101-120000-v0.2.0-0001_y.db')

const READY: StorageReady = {
  status: 'ready',
  database: {} as DatabaseConnection,
  backupPath: null,
  periodicBackupPath: null,
  pendingRestore: null,
  settings: createMemorySettingsStore(),
  close: () => undefined
}

function failed(failure: StorageFailure): StorageRuntime {
  return {
    status: 'failed',
    failure,
    pendingRestore: null,
    settings: createMemorySettingsStore(),
    close: () => undefined
  }
}

/**
 * Diálogo falso: `answers` dice qué botón se pulsa en cada diálogo, por su texto.
 * Guarda todos los diálogos mostrados.
 */
function setup(
  failure: StorageFailure,
  answers: string[],
  overrides: Partial<StorageRecoveryDeps> = {},
  locale: Locale = 'es'
) {
  const shown: StorageMessageBoxOptions[] = []
  const queue = [...answers]
  const showMessageBox = vi.fn((options: StorageMessageBoxOptions) => {
    shown.push(options)
    const answer = queue.shift()
    if (answer === undefined) throw new Error(`Diálogo sin respuesta: ${options.message}`)
    const index = options.buttons.indexOf(answer)
    if (index < 0) throw new Error(`No hay botón "${answer}" en ${options.buttons.join(' · ')}`)
    return index
  })
  const deps: StorageRecoveryDeps = {
    failure,
    userDataDir: USER_DATA,
    locale,
    t: createMainI18n(locale).t,
    showMessageBox,
    openDataFolder: vi.fn(),
    retry: vi.fn(() => READY),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    listBackups: vi.fn(() => [NEWEST, OLDER]),
    restoreBackup: vi.fn(),
    moveDatabaseToDamaged: vi.fn(() => []),
    ...overrides
  }
  const run = () => runStorageRecovery(deps)
  return { deps, shown, run }
}

describe('runStorageRecovery (ADR 0013 D5)', () => {
  it('locked: Reintentar · Salir; Reintentar que va bien sigue el arranque', () => {
    const { shown, run, deps } = setup({ kind: 'locked', code: 'SQLITE_BUSY' }, ['Reintentar'])
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(shown[0]).toEqual({
      type: 'error',
      title: 'Sona',
      message: 'Otro programa está usando la base de datos de Sona.',
      detail:
        'Puede que la tengas abierta en un visor de SQLite. Ciérralo y pulsa Reintentar.\n\nCódigo: SQLITE_BUSY',
      buttons: ['Reintentar', 'Salir'],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    })
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: false })
  })

  it('Salir termina sin reintentar', () => {
    const { run, deps } = setup({ kind: 'locked', code: 'SQLITE_BUSY' }, ['Salir'])
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.retry).not.toHaveBeenCalled()
  })

  it('Abrir la carpeta de datos la abre y vuelve a mostrar el mismo diálogo', () => {
    const { run, deps, shown } = setup({ kind: 'inaccessible', code: 'EACCES' }, [
      'Abrir la carpeta de datos',
      'Salir'
    ])
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.openDataFolder).toHaveBeenCalledOnce()
    expect(shown).toHaveLength(2)
    expect(shown[1]).toEqual(shown[0])
    expect(shown[0]?.buttons).toEqual(['Reintentar', 'Abrir la carpeta de datos', 'Salir'])
  })

  it('si el reintento falla de otra forma, muestra el fallo nuevo', () => {
    const { run, shown } = setup({ kind: 'locked', code: 'SQLITE_BUSY' }, ['Reintentar', 'Salir'], {
      retry: vi.fn(() =>
        failed({ kind: 'migration-failed', code: 'FOREIGN_KEY_CHECK', migrationTag: '0003_x' })
      )
    })
    expect(run()).toEqual({ status: 'quit' })
    expect(shown[1]).toMatchObject({
      message: 'No se ha podido actualizar la base de datos a esta versión de Sona.',
      buttons: ['Abrir la carpeta de datos', 'Salir'],
      cancelId: 1
    })
    expect(shown[1]?.detail).toMatch(/Código: FOREIGN_KEY_CHECK \(0003_x\)$/)
  })

  it('disk-full: indica los MB necesarios con el formato del idioma', () => {
    const { run, shown } = setup({ kind: 'disk-full', code: 'DISK_SPACE', requiredMb: 1234 }, [
      'Salir'
    ])
    run()
    expect(shown[0]?.detail).toContain('al menos 1234 MB libres')
    expect(shown[0]?.detail).toMatch(/Código: DISK_SPACE$/)
  })

  it('newer-version: aviso, Salir es el predeterminado y no se ofrece restaurar', () => {
    const { run, shown } = setup({ kind: 'newer-version', code: 'NEWER_VERSION' }, ['Salir'])
    run()
    expect(shown[0]).toMatchObject({
      type: 'warning',
      buttons: ['Salir', 'Abrir la carpeta de datos'],
      defaultId: 0,
      cancelId: 0
    })
  })

  it('unknown: el detalle es solo el código', () => {
    const { run, shown } = setup({ kind: 'unknown', code: 'TypeError' }, ['Salir'])
    run()
    expect(shown[0]?.detail).toBe('Código: TypeError')
  })

  it('backup-failed: Reintentar · Abrir carpeta · Salir', () => {
    const { run, shown } = setup({ kind: 'backup-failed', code: 'SQLITE_ERROR' }, ['Salir'])
    run()
    expect(shown[0]?.buttons).toEqual(['Reintentar', 'Abrir la carpeta de datos', 'Salir'])
  })
})

describe('runStorageRecovery: BD dañada', () => {
  const CORRUPT: StorageFailure = { kind: 'corrupt', code: 'SQLITE_NOTADB' }

  it('con copias: Restaurar copia… → confirmar → restaura la más reciente y reintenta', () => {
    const { run, deps, shown } = setup(CORRUPT, ['Restaurar copia…', 'Restaurar'])
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(shown[0]?.buttons).toEqual(['Restaurar copia…', 'Abrir la carpeta de datos', 'Salir'])
    expect(shown[0]?.detail).toContain('(5 dic 2026')
    expect(shown[1]).toMatchObject({
      type: 'question',
      buttons: ['Restaurar', 'Cancelar', 'Elegir otra…'],
      defaultId: 0,
      cancelId: 1
    })
    expect(shown[1]?.message).toMatch(/^¿Restaurar la copia del 5 dic 2026/)
    expect(deps.restoreBackup).toHaveBeenCalledExactlyOnceWith(USER_DATA, NEWEST.path)
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: true, startEmpty: false })
  })

  it('Elegir otra… lista las copias y confirma la elegida', () => {
    const olderLabel = new Intl.DateTimeFormat('es', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(OLDER.createdAt)
    const { run, deps, shown } = setup(CORRUPT, [
      'Restaurar copia…',
      'Elegir otra…',
      olderLabel,
      'Restaurar'
    ])
    run()
    expect(shown[2]?.buttons).toHaveLength(3) // 2 copias + Cancelar
    expect(shown[2]?.cancelId).toBe(2)
    expect(shown[3]?.message).toContain('1 nov 2026')
    expect(deps.restoreBackup).toHaveBeenCalledExactlyOnceWith(USER_DATA, OLDER.path)
  })

  it('Cancelar en la confirmación vuelve al diálogo de fallo sin tocar nada', () => {
    const { run, deps } = setup(CORRUPT, ['Restaurar copia…', 'Cancelar', 'Salir'])
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.restoreBackup).not.toHaveBeenCalled()
  })

  it('con una sola copia no se ofrece Elegir otra…', () => {
    const { run, shown } = setup(CORRUPT, ['Restaurar copia…', 'Cancelar', 'Salir'], {
      listBackups: () => [NEWEST]
    })
    run()
    expect(shown[1]?.buttons).toEqual(['Restaurar', 'Cancelar'])
  })

  it('si restaurar falla, muestra ese fallo (p. ej. fichero bloqueado)', () => {
    const { run, shown, deps } = setup(CORRUPT, ['Restaurar copia…', 'Restaurar', 'Salir'], {
      restoreBackup: vi.fn(() => {
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
      })
    })
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.retry).not.toHaveBeenCalled()
    expect(shown[2]?.message).toBe('Otro programa está usando la base de datos de Sona.')
  })

  it('sin copias: Empezar con una base de datos vacía… → confirmar → aparta la dañada y reintenta', () => {
    const { run, deps, shown } = setup(
      CORRUPT,
      ['Empezar con una base de datos vacía…', 'Empezar de cero'],
      {
        listBackups: () => []
      }
    )
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(shown[0]?.buttons).toEqual([
      'Empezar con una base de datos vacía…',
      'Abrir la carpeta de datos',
      'Salir'
    ])
    expect(shown[0]?.detail).toMatch(/^No hay copias de seguridad\./)
    // En la confirmación, lo predeterminado es Cancelar.
    expect(shown[1]).toMatchObject({
      buttons: ['Empezar de cero', 'Cancelar'],
      defaultId: 1,
      cancelId: 1
    })
    expect(deps.moveDatabaseToDamaged).toHaveBeenCalledExactlyOnceWith(USER_DATA)
    // Solo tras confirmar se permite crear una BD vacía (ADR 0013: nunca por error).
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: true })
  })

  it('sin copias, Cancelar no aparta nada', () => {
    const { run, deps } = setup(
      CORRUPT,
      ['Empezar con una base de datos vacía…', 'Cancelar', 'Salir'],
      {
        listBackups: () => []
      }
    )
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.moveDatabaseToDamaged).not.toHaveBeenCalled()
  })

  it('si no se pueden listar las copias, se ofrece empezar de cero', () => {
    const { run, shown } = setup(CORRUPT, ['Salir'], {
      listBackups: () => {
        throw new Error('EACCES')
      }
    })
    run()
    expect(shown[0]?.buttons[0]).toBe('Empezar con una base de datos vacía…')
  })

  it('en inglés británico', () => {
    const { run, shown } = setup(CORRUPT, ['Restore backup…', 'Restore'], {}, 'en-GB')
    run()
    expect(shown[0]).toMatchObject({
      message: "Sona's database is damaged.",
      buttons: ['Restore backup…', 'Open data folder', 'Quit']
    })
    expect(shown[0]?.detail).toContain('(5 Dec 2026')
    expect(shown[0]?.detail).toMatch(/Code: SQLITE_NOTADB$/)
    expect(shown[1]?.buttons).toEqual(['Restore', 'Cancel', 'Choose another…'])
  })
})

describe('runStorageRecovery: falta sona.db (missing)', () => {
  const MISSING: StorageFailure = { kind: 'missing', code: 'DATABASE_MISSING' }

  it('con copias: Restaurar copia… · Reintentar · Abrir carpeta · Empezar vacía… · Salir', () => {
    const { run, shown } = setup(MISSING, ['Salir'])
    expect(run()).toEqual({ status: 'quit' })
    expect(shown[0]).toMatchObject({
      type: 'error',
      message: 'No se encuentra la base de datos de Sona.',
      buttons: [
        'Restaurar copia…',
        'Reintentar',
        'Abrir la carpeta de datos',
        'Empezar con una base de datos vacía…',
        'Salir'
      ],
      defaultId: 0,
      cancelId: 4
    })
    expect(shown[0]?.detail).toContain('(5 dic 2026')
    expect(shown[0]?.detail).toMatch(/Código: DATABASE_MISSING$/)
  })

  it('Reintentar no permite crear una BD vacía; si sigue faltando, vuelve el mismo diálogo', () => {
    const { run, deps, shown } = setup(MISSING, ['Reintentar', 'Salir'], {
      retry: vi.fn(() => failed(MISSING))
    })
    expect(run()).toEqual({ status: 'quit' })
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: false })
    expect(shown[1]).toEqual(shown[0])
  })

  it('con copias, la confirmación de empezar vacía dice que se guardan en backups/previous', () => {
    const { run, deps, shown } = setup(MISSING, [
      'Empezar con una base de datos vacía…',
      'Empezar de cero'
    ])
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(shown[1]?.detail).toBe(
      'Empezarás sin canciones ni arreglos. Las copias de seguridad que hay se guardarán aparte, en backups\\previous, y no se borrarán.'
    )
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: true })
  })

  it('con copias, en inglés británico', () => {
    const { run, shown } = setup(
      MISSING,
      ['Start with an empty database…', 'Cancel', 'Quit'],
      {},
      'en-GB'
    )
    expect(run()).toEqual({ status: 'quit' })
    expect(shown[1]?.detail).toBe(
      "You'll start with no songs or arrangements. The existing backups will be kept separately, in backups\\previous, and won't be deleted."
    )
  })

  it('Restaurar copia… restaura y reintenta como restaurada', () => {
    const { run, deps } = setup(MISSING, ['Restaurar copia…', 'Restaurar'])
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(deps.restoreBackup).toHaveBeenCalledExactlyOnceWith(USER_DATA, NEWEST.path)
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: true, startEmpty: false })
  })

  it('sin copias: Reintentar · Abrir carpeta · Empezar vacía… · Salir; empezar pide confirmación', () => {
    const { run, deps, shown } = setup(
      MISSING,
      ['Empezar con una base de datos vacía…', 'Empezar de cero'],
      { listBackups: () => [] }
    )
    expect(run()).toEqual({ status: 'ready', storage: READY })
    expect(shown[0]?.buttons).toEqual([
      'Reintentar',
      'Abrir la carpeta de datos',
      'Empezar con una base de datos vacía…',
      'Salir'
    ])
    expect(shown[0]?.detail).toMatch(/También puedes empezar con una base de datos vacía\./)
    // Sin fichero dañado: la confirmación no habla de guardarlo aparte.
    expect(shown[1]).toMatchObject({
      detail: 'Empezarás sin canciones ni arreglos.',
      buttons: ['Empezar de cero', 'Cancelar'],
      defaultId: 1,
      cancelId: 1
    })
    expect(deps.moveDatabaseToDamaged).toHaveBeenCalledExactlyOnceWith(USER_DATA)
    expect(deps.retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: true })
  })

  it('si restaurar no pudo devolver la BD a su sitio, Reintentar lleva a missing y no a una BD vacía', () => {
    const retry = vi.fn(() => failed(MISSING))
    const { run, shown } = setup(
      { kind: 'corrupt', code: 'SQLITE_NOTADB' },
      ['Restaurar copia…', 'Restaurar', 'Reintentar', 'Salir'],
      {
        restoreBackup: vi.fn(() => {
          throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' })
        }),
        retry
      }
    )
    expect(run()).toEqual({ status: 'quit' })
    expect(retry).toHaveBeenCalledExactlyOnceWith({ restored: false, startEmpty: false })
    expect(shown[3]?.message).toBe('No se encuentra la base de datos de Sona.')
  })

  it('en inglés británico', () => {
    const { run, shown } = setup(MISSING, ['Quit'], { listBackups: () => [] }, 'en-GB')
    run()
    expect(shown[0]).toMatchObject({
      message: "Sona can't find its database.",
      buttons: ['Try again', 'Open data folder', 'Start with an empty database…', 'Quit']
    })
    expect(shown[0]?.detail).toMatch(/Code: DATABASE_MISSING$/)
  })
})
