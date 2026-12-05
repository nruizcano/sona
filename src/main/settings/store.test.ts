import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createJsonFileSettingsStore, createMemorySettingsStore } from './store'

describe('createMemorySettingsStore', () => {
  it('lee los valores iniciales y guarda varios a la vez', () => {
    const store = createMemorySettingsStore({ a: '1' })
    expect(store.get('a')).toBe('1')
    expect(store.get('b')).toBeUndefined()
    store.set({ a: '2', b: '3' })
    expect(store.get('a')).toBe('2')
    expect(store.get('b')).toBe('3')
  })
})

describe('createJsonFileSettingsStore', () => {
  let dir: string
  let file: string
  const logger = { warn: vi.fn() }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'sona-settings-'))
    file = join(dir, 'settings.json')
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('sin fichero empieza vacío y no avisa', () => {
    const store = createJsonFileSettingsStore(file, logger)
    expect(store.get('ui.locale')).toBeUndefined()
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('guarda en disco y otra instancia lo lee (persiste entre arranques)', () => {
    createJsonFileSettingsStore(file, logger).set({ 'ui.locale': 'en-GB' })
    createJsonFileSettingsStore(file, logger).set({ 'music.noteNaming': 'letters' })
    const reopened = createJsonFileSettingsStore(file, logger)
    expect(reopened.get('ui.locale')).toBe('en-GB')
    expect(reopened.get('music.noteNaming')).toBe('letters')
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      version: 1,
      values: { 'ui.locale': 'en-GB', 'music.noteNaming': 'letters' }
    })
    expect(existsSync(`${file}.tmp`)).toBe(false)
  })

  it('crea la carpeta si no existe', () => {
    const nested = join(dir, 'a', 'b', 'settings.json')
    createJsonFileSettingsStore(nested, logger).set({ k: 'v' })
    expect(createJsonFileSettingsStore(nested, logger).get('k')).toBe('v')
  })

  it('fichero corrupto → vacío, avisa sin el contenido y se sobrescribe al guardar', () => {
    writeFileSync(file, '{ secreto', 'utf8')
    const store = createJsonFileSettingsStore(file, logger)
    expect(store.get('ui.locale')).toBeUndefined()
    expect(logger.warn).toHaveBeenCalledOnce()
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('secreto')
    store.set({ 'ui.locale': 'es' })
    expect(createJsonFileSettingsStore(file, logger).get('ui.locale')).toBe('es')
  })

  it('formato desconocido → vacío y avisa', () => {
    writeFileSync(file, JSON.stringify({ version: 2, values: { 'ui.locale': 'es' } }), 'utf8')
    expect(createJsonFileSettingsStore(file, logger).get('ui.locale')).toBeUndefined()
    expect(logger.warn).toHaveBeenCalledOnce()
  })

  it('ignora los valores que no son texto', () => {
    writeFileSync(file, JSON.stringify({ version: 1, values: { a: 'x', b: 3, c: null } }), 'utf8')
    const store = createJsonFileSettingsStore(file, logger)
    expect(store.get('a')).toBe('x')
    expect(store.get('b')).toBeUndefined()
    expect(store.get('c')).toBeUndefined()
  })

  it('si falla la escritura, lanza y no cambia lo que hay en memoria', () => {
    const store = createJsonFileSettingsStore(file, logger)
    store.set({ a: '1' })
    // Una carpeta con el nombre del fichero temporal hace fallar la escritura.
    mkdirSync(`${file}.tmp`)
    expect(() => store.set({ a: '2' })).toThrow()
    expect(store.get('a')).toBe('1')
    expect(createJsonFileSettingsStore(file, logger).get('a')).toBe('1')
  })
})
