import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startI18n } from '../i18n/startup'
import {
  DATABASE_FILE_NAME,
  LEGACY_SETTINGS_FILE_NAME,
  startStorage,
  type StorageRuntime
} from './startup'
import { SOURCE_MIGRATIONS_FOLDER } from './testDatabase'

let dir: string
let runtime: StorageRuntime | undefined
const logger = { warn: vi.fn(), error: vi.fn() }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-startup-'))
})
afterEach(() => {
  runtime?.close()
  runtime = undefined
  rmSync(dir, { recursive: true, force: true })
})

function start(): StorageRuntime {
  runtime = startStorage({ userDataDir: dir, migrationsFolder: SOURCE_MIGRATIONS_FOLDER, logger })
  return runtime
}

function writeLegacy(values: Record<string, string>): void {
  writeFileSync(
    join(dir, LEGACY_SETTINGS_FILE_NAME),
    JSON.stringify({ version: 1, values }),
    'utf8'
  )
}

describe('startStorage', () => {
  it('crea sona.db y guarda los ajustes entre arranques', () => {
    start().settings.set({ 'ui.locale': 'en-GB' })
    runtime?.close()
    expect(existsSync(join(dir, DATABASE_FILE_NAME))).toBe(true)
    expect(start().settings.get('ui.locale')).toBe('en-GB')
  })

  it('migra settings.json una vez y el idioma se conserva (incluido --lang)', () => {
    writeLegacy({ 'ui.locale': 'en-GB', 'music.noteNaming': 'letters' })
    const storage = start()
    expect(existsSync(join(dir, LEGACY_SETTINGS_FILE_NAME))).toBe(false)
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
    start().settings.set({ 'ui.locale': 'es' })
    runtime?.close()
    writeLegacy({ 'ui.locale': 'en-GB' })
    expect(start().settings.get('ui.locale')).toBe('es')
  })

  it('si la BD no abre: modo degradado en memoria con settings.json, sin borrarlo', () => {
    writeLegacy({ 'ui.locale': 'en-GB' })
    runtime = startStorage({
      userDataDir: dir,
      migrationsFolder: SOURCE_MIGRATIONS_FOLDER,
      logger,
      open: () => {
        throw new Error('SQLITE_CORRUPT')
      }
    })
    expect(runtime.database).toBeNull()
    expect(runtime.settings.get('ui.locale')).toBe('en-GB')
    expect(existsSync(join(dir, LEGACY_SETTINGS_FILE_NAME))).toBe(true)
    expect(logger.error).toHaveBeenCalledOnce()
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(dir)
  })
})
