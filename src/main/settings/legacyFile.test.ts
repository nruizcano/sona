import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { migrateLegacySettingsFile, readLegacySettingsFile } from './legacyFile'

let dir: string
let file: string
const logger = { warn: vi.fn() }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-legacy-'))
  file = join(dir, 'settings.json')
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function writeLegacy(values: Record<string, unknown>): void {
  writeFileSync(file, JSON.stringify({ version: 1, values }), 'utf8')
}

describe('readLegacySettingsFile', () => {
  it('distingue fichero ausente, válido e inválido', () => {
    expect(readLegacySettingsFile(file)).toEqual({ status: 'missing' })
    writeLegacy({ 'ui.locale': 'en-GB', n: 3 })
    expect(readLegacySettingsFile(file)).toEqual({ status: 'ok', values: { 'ui.locale': 'en-GB' } })
    writeFileSync(file, '{ roto', 'utf8')
    expect(readLegacySettingsFile(file)).toEqual({ status: 'invalid' })
    writeFileSync(file, JSON.stringify({ version: 2, values: {} }), 'utf8')
    expect(readLegacySettingsFile(file)).toEqual({ status: 'invalid' })
  })
})

describe('migrateLegacySettingsFile', () => {
  it('sin fichero no hace nada', () => {
    const insertMissing = vi.fn()
    expect(migrateLegacySettingsFile({ filePath: file, insertMissing, logger })).toBe('none')
    expect(insertMissing).not.toHaveBeenCalled()
  })

  it('copia los valores y borra el fichero', () => {
    writeLegacy({ 'ui.locale': 'en-GB' })
    const insertMissing = vi.fn()
    expect(migrateLegacySettingsFile({ filePath: file, insertMissing, logger })).toBe('migrated')
    expect(insertMissing).toHaveBeenCalledWith({ 'ui.locale': 'en-GB' })
    expect(existsSync(file)).toBe(false)
  })

  it('si la copia falla, conserva el fichero y no lanza', () => {
    writeLegacy({ 'ui.locale': 'en-GB' })
    const insertMissing = vi.fn(() => {
      throw new Error('SQLITE_BUSY')
    })
    expect(migrateLegacySettingsFile({ filePath: file, insertMissing, logger })).toBe('failed')
    expect(existsSync(file)).toBe(true)
    expect(logger.warn).toHaveBeenCalled()
  })

  it('si no se puede borrar, devuelve copied (se reintenta al arrancar)', () => {
    // Una carpeta con ese nombre no se puede leer como fichero: simula el fallo de
    // borrado con un fichero que se lee bien pero se borra dentro de insertMissing
    // y se sustituye por una carpeta.
    writeLegacy({ a: '1' })
    const insertMissing = vi.fn(() => {
      rmSync(file)
      mkdirSync(file)
      writeFileSync(join(file, 'x'), '')
    })
    expect(migrateLegacySettingsFile({ filePath: file, insertMissing, logger })).toBe('copied')
  })

  it('un fichero inválido se aparta como .invalid, sin perderlo ni registrar su contenido', () => {
    writeFileSync(file, '{ secreto', 'utf8')
    const insertMissing = vi.fn()
    expect(migrateLegacySettingsFile({ filePath: file, insertMissing, logger })).toBe('invalid')
    expect(insertMissing).not.toHaveBeenCalled()
    expect(existsSync(file)).toBe(false)
    expect(readFileSync(`${file}.invalid`, 'utf8')).toBe('{ secreto')
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secreto')
  })
})
