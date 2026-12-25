import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEV_USER_DATA_DIR_NAME, configureUserData, type UserDataApp } from './userData'

let appData: string

beforeEach(() => {
  appData = mkdtempSync(join(tmpdir(), 'sona-user-data-'))
})

afterEach(() => {
  rmSync(appData, { recursive: true, force: true })
})

function fakeApp(isPackaged: boolean) {
  return {
    isPackaged,
    getPath: () => appData,
    setPath: vi.fn<UserDataApp['setPath']>()
  } satisfies UserDataApp
}

describe('configureUserData', () => {
  it('sin empaquetar usa una carpeta propia y la crea', () => {
    const app = fakeApp(false)
    configureUserData(app)

    const dir = join(appData, DEV_USER_DATA_DIR_NAME)
    expect(app.setPath).toHaveBeenCalledExactlyOnceWith('userData', dir)
    expect(readdirSync(dir)).toEqual([])
  })

  it('no usa la carpeta de la app instalada', () => {
    expect(DEV_USER_DATA_DIR_NAME.toLowerCase()).not.toBe('sona')
  })

  it('conserva lo que ya hay en la carpeta de desarrollo', () => {
    configureUserData(fakeApp(false))
    const file = join(appData, DEV_USER_DATA_DIR_NAME, 'sona.db')
    writeFileSync(file, 'datos')

    configureUserData(fakeApp(false))
    expect(existsSync(file)).toBe(true)
  })

  it('empaquetada no cambia ni crea nada', () => {
    const app = fakeApp(true)
    configureUserData(app)

    expect(app.setPath).not.toHaveBeenCalled()
    expect(readdirSync(appData)).toEqual([])
  })
})
