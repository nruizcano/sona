import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './client'
import {
  classifyStorageError,
  safeErrorMessage,
  StorageFailureError,
  type StorageFailureKind,
  type StoragePhase
} from './failure'
import { MigrationError } from './migrator'

function codeError(code: string): Error {
  return Object.assign(new Error(`fallo ${code}`), { code })
}

describe('classifyStorageError (ADR 0013 D4)', () => {
  it.each<[code: string, kind: StorageFailureKind]>([
    ['SQLITE_BUSY', 'locked'],
    ['SQLITE_BUSY_SNAPSHOT', 'locked'],
    ['SQLITE_LOCKED', 'locked'],
    ['SQLITE_LOCKED_SHAREDCACHE', 'locked'],
    ['EBUSY', 'locked'],
    ['SQLITE_CANTOPEN', 'inaccessible'],
    ['SQLITE_CANTOPEN_ISDIR', 'inaccessible'],
    ['SQLITE_READONLY', 'inaccessible'],
    ['SQLITE_READONLY_DIRECTORY', 'inaccessible'],
    ['SQLITE_PERM', 'inaccessible'],
    ['SQLITE_AUTH', 'inaccessible'],
    ['SQLITE_IOERR', 'inaccessible'],
    ['SQLITE_IOERR_WRITE', 'inaccessible'],
    ['EACCES', 'inaccessible'],
    ['EPERM', 'inaccessible'],
    ['SQLITE_FULL', 'disk-full'],
    ['ENOSPC', 'disk-full'],
    ['SQLITE_NOTADB', 'corrupt'],
    ['SQLITE_CORRUPT', 'corrupt'],
    ['SQLITE_CORRUPT_INDEX', 'corrupt']
  ])('%s → %s en cualquier fase', (code, kind) => {
    for (const phase of ['open', 'check', 'backup', 'migrate'] as StoragePhase[]) {
      expect(classifyStorageError(codeError(code), phase)).toEqual({ kind, code })
    }
  })

  it('los demás errores dependen de la fase', () => {
    const error = codeError('SQLITE_ERROR')
    expect(classifyStorageError(error, 'open').kind).toBe('unknown')
    expect(classifyStorageError(error, 'check').kind).toBe('unknown')
    expect(classifyStorageError(error, 'backup')).toEqual({
      kind: 'backup-failed',
      code: 'SQLITE_ERROR'
    })
    expect(classifyStorageError(error, 'migrate')).toEqual({
      kind: 'migration-failed',
      code: 'SQLITE_ERROR'
    })
  })

  it('FOREIGN_KEY_CHECK en la migración: migration-failed con el tag', () => {
    const error = new MigrationError('FK', { code: 'FOREIGN_KEY_CHECK', migrationTag: '0003_x' })
    expect(classifyStorageError(error, 'migrate')).toEqual({
      kind: 'migration-failed',
      code: 'FOREIGN_KEY_CHECK',
      migrationTag: '0003_x'
    })
  })

  it('un error de SQLite durante la migración se clasifica por su código', () => {
    const error = new MigrationError('lleno', {
      code: 'SQLITE_FULL',
      migrationTag: '0003_x',
      cause: codeError('SQLITE_FULL')
    })
    expect(classifyStorageError(error, 'migrate')).toEqual({
      kind: 'disk-full',
      code: 'SQLITE_FULL'
    })
  })

  it('busca el código en `cause` si el error lo envuelve', () => {
    const wrapped = new Error('envuelto', { cause: codeError('SQLITE_BUSY') })
    expect(classifyStorageError(wrapped, 'open')).toEqual({ kind: 'locked', code: 'SQLITE_BUSY' })
  })

  it('sin código: el nombre del error, o UNKNOWN', () => {
    expect(classifyStorageError(new TypeError('x'), 'open')).toEqual({
      kind: 'unknown',
      code: 'TypeError'
    })
    expect(classifyStorageError('texto', 'open')).toEqual({ kind: 'unknown', code: 'UNKNOWN' })
    expect(classifyStorageError(null, 'backup')).toEqual({ kind: 'backup-failed', code: 'UNKNOWN' })
  })

  it('StorageFailureError se devuelve tal cual', () => {
    const failure = { kind: 'disk-full' as const, code: 'DISK_SPACE', requiredMb: 120 }
    expect(classifyStorageError(new StorageFailureError(failure), 'check')).toEqual(failure)
  })

  it('error real: un fichero que no es SQLite da SQLITE_NOTADB → corrupt', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sona-failure-'))
    try {
      const filePath = join(dir, 'sona.db')
      writeFileSync(filePath, 'basura '.repeat(200))
      let error: unknown
      try {
        openDatabase({ filePath }).close()
      } catch (caught) {
        error = caught
      }
      expect(classifyStorageError(error, 'open')).toEqual({
        kind: 'corrupt',
        code: 'SQLITE_NOTADB'
      })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('error real: una carpeta en lugar del fichero no se puede abrir → inaccessible', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sona-failure-'))
    try {
      let error: unknown
      try {
        openDatabase({ filePath: dir }).close()
      } catch (caught) {
        error = caught
      }
      expect(classifyStorageError(error, 'open').kind).toBe('inaccessible')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('safeErrorMessage', () => {
  it('de los errores de fs solo guarda la llamada (el mensaje lleva la ruta)', () => {
    const path = join(tmpdir(), 'sona-no-existe', 'settings.json')
    let error: unknown
    try {
      readFileSync(path)
    } catch (caught) {
      error = caught
    }
    expect(safeErrorMessage(error)).toBe('open')
  })

  it('quita rutas de Windows y de Unix del mensaje', () => {
    expect(
      safeErrorMessage(new Error('cannot open C:\\Users\\nerea\\AppData\\Roaming\\sona\\sona.db'))
    ).toBe('cannot open <ruta>')
    expect(safeErrorMessage(new Error("file '/home/x/sona.db' is busy"))).toBe(
      "file '<ruta>' is busy"
    )
    expect(safeErrorMessage(new Error('database is locked'))).toBe('database is locked')
    expect(safeErrorMessage('texto')).toBe('')
  })
})
