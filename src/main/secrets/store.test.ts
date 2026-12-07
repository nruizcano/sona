import { describe, expect, it, vi } from 'vitest'
import type { DatabaseConnection } from '../db/client'
import { createSqliteSettingsStore } from '../db/repositories/settings'
import { settings } from '../db/schema'
import { openTestDatabase } from '../db/testDatabase'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import {
  SECRET_ENV_VARS,
  SECRET_NAMES,
  createSecretStore,
  isSecretName,
  secretSettingsKey,
  type AsyncSafeStorage,
  type SecretStoreDeps,
  type SecretStoreError
} from './store'

const KEY = 'sk-test-0123456789abcdef'

/**
 * Doble de `safeStorage`: "cifra" con XOR y una cabecera, para que el texto
 * cifrado no contenga el original (ni en claro ni en base64).
 */
function fakeSafeStorage(options: { available?: boolean } = {}) {
  const state = { available: options.available ?? true, shouldReEncrypt: false }
  const xor = (bytes: Buffer): Buffer => Buffer.from(bytes.map((byte) => byte ^ 0x5a))
  const safeStorage = {
    isAsyncEncryptionAvailable: vi.fn(() => Promise.resolve(state.available)),
    encryptStringAsync: vi.fn((plainText: string) => {
      if (!state.available) return Promise.reject(new Error('no disponible'))
      return Promise.resolve(Buffer.concat([Buffer.from('DPAPI'), xor(Buffer.from(plainText))]))
    }),
    decryptStringAsync: vi.fn((encrypted: Buffer) => {
      if (!state.available) return Promise.reject(new Error('no disponible'))
      if (encrypted.subarray(0, 5).toString() !== 'DPAPI') {
        return Promise.reject(new Error('datos no válidos'))
      }
      return Promise.resolve({
        shouldReEncrypt: state.shouldReEncrypt,
        result: xor(encrypted.subarray(5)).toString()
      })
    })
  } satisfies AsyncSafeStorage
  return { safeStorage, state }
}

function setup(overrides: Partial<SecretStoreDeps> = {}) {
  const fake = fakeSafeStorage()
  const settingsStore = createMemorySettingsStore()
  const logger = { warn: vi.fn<(message: string) => void>() }
  const secrets = createSecretStore({
    store: settingsStore,
    safeStorage: fake.safeStorage,
    isPackaged: true,
    logger,
    ...overrides
  })
  return { secrets, settingsStore, logger, ...fake }
}

async function expectSecretError(promise: Promise<unknown>, code: SecretStoreError['code']) {
  await expect(promise).rejects.toMatchObject({ name: 'SecretStoreError', code })
}

describe('nombres de secretos', () => {
  it('son una lista cerrada, cada uno con su variable de entorno', () => {
    expect(SECRET_NAMES).toEqual(['getSongBpmApiKey', 'anthropicApiKey'])
    expect(SECRET_ENV_VARS).toEqual({
      getSongBpmApiKey: 'SONA_GETSONGBPM_API_KEY',
      anthropicApiKey: 'SONA_ANTHROPIC_API_KEY'
    })
    expect(isSecretName('anthropicApiKey')).toBe(true)
    expect(isSecretName('ui.locale')).toBe(false)
    expect(isSecretName(42)).toBe(false)
  })
})

describe('createSecretStore', () => {
  it('ida y vuelta: guarda cifrado y lo devuelve descifrado', async () => {
    const { secrets } = setup()
    expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(false)
    expect(await secrets.getSecret('getSongBpmApiKey')).toBeUndefined()

    await secrets.setSecret('getSongBpmApiKey', `  ${KEY}  `)
    expect(await secrets.getSecret('getSongBpmApiKey')).toBe(KEY)
    expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(true)
    expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('stored')
    // Cada secreto va por separado.
    expect(await secrets.getSecret('anthropicApiKey')).toBeUndefined()
  })

  it('nunca guarda el secreto en claro', async () => {
    const { secrets, settingsStore } = setup()
    await secrets.setSecret('anthropicApiKey', KEY)
    const stored = settingsStore.get(secretSettingsKey('anthropicApiKey'))
    expect(stored).toMatch(/^v1:[A-Za-z0-9+/=]+$/)
    expect(stored).not.toContain(KEY)
    expect(stored).not.toContain(Buffer.from(KEY).toString('base64'))
    expect(Buffer.from(stored!.slice(3), 'base64').toString()).not.toContain(KEY)
  })

  it('con SQLite, la tabla settings solo contiene el texto cifrado', async () => {
    const connection: DatabaseConnection = openTestDatabase()
    try {
      const { safeStorage } = fakeSafeStorage()
      const store = createSqliteSettingsStore(connection.db)
      const secrets = createSecretStore({ store, safeStorage, isPackaged: true })
      await secrets.setSecret('getSongBpmApiKey', KEY)
      const rows = connection.db.select().from(settings).all()
      expect(rows).toHaveLength(1)
      expect(rows[0]?.key).toBe('secrets.getSongBpmApiKey')
      expect(JSON.stringify(rows)).not.toContain(KEY)
      // Otra instancia (otro arranque) lo lee.
      const again = createSecretStore({ store, safeStorage, isPackaged: true })
      expect(await again.getSecret('getSongBpmApiKey')).toBe(KEY)
    } finally {
      connection.close()
    }
  })

  it('sobrescribe el secreto al guardarlo de nuevo', async () => {
    const { secrets } = setup()
    await secrets.setSecret('anthropicApiKey', 'primera')
    await secrets.setSecret('anthropicApiKey', 'segunda')
    expect(await secrets.getSecret('anthropicApiKey')).toBe('segunda')
  })

  it('borrar elimina el valor guardado', async () => {
    const { secrets, settingsStore } = setup()
    await secrets.setSecret('anthropicApiKey', KEY)
    await secrets.setSecret('getSongBpmApiKey', 'otra')
    await secrets.deleteSecret('anthropicApiKey')
    expect(settingsStore.get(secretSettingsKey('anthropicApiKey'))).toBeUndefined()
    expect(await secrets.hasSecret('anthropicApiKey')).toBe(false)
    expect(await secrets.getSecret('anthropicApiKey')).toBeUndefined()
    expect(await secrets.getSecretSource('anthropicApiKey')).toBeNull()
    expect(await secrets.getSecret('getSongBpmApiKey')).toBe('otra')
    // Borrar lo que no existe no falla.
    await expect(secrets.deleteSecret('anthropicApiKey')).resolves.toBeUndefined()
  })

  it('si el cifrado no está disponible, error tipado y no guarda nada', async () => {
    const unavailable = fakeSafeStorage({ available: false }).safeStorage
    const { secrets, settingsStore } = setup({ safeStorage: unavailable })
    const set = vi.spyOn(settingsStore, 'set')
    await expectSecretError(secrets.setSecret('anthropicApiKey', KEY), 'ENCRYPTION_UNAVAILABLE')
    expect(set).not.toHaveBeenCalled()
    expect(settingsStore.get(secretSettingsKey('anthropicApiKey'))).toBeUndefined()
    expect(unavailable.encryptStringAsync).not.toHaveBeenCalled()
  })

  it('si isAsyncEncryptionAvailable lanza, también es ENCRYPTION_UNAVAILABLE', async () => {
    const { safeStorage } = fakeSafeStorage()
    safeStorage.isAsyncEncryptionAvailable.mockRejectedValue(new Error('antes de ready'))
    const { secrets } = setup({ safeStorage })
    await expectSecretError(secrets.setSecret('anthropicApiKey', KEY), 'ENCRYPTION_UNAVAILABLE')
  })

  it('si el cifrado deja de estar disponible, leer da ENCRYPTION_UNAVAILABLE', async () => {
    const { secrets, state } = setup()
    await secrets.setSecret('anthropicApiKey', KEY)
    state.available = false
    await expectSecretError(secrets.getSecret('anthropicApiKey'), 'ENCRYPTION_UNAVAILABLE')
    // Saber si hay clave no exige descifrar.
    expect(await secrets.hasSecret('anthropicApiKey')).toBe(true)
  })

  it('un valor guardado que no se puede descifrar da DECRYPTION_FAILED', async () => {
    const { secrets, settingsStore } = setup()
    settingsStore.set({ [secretSettingsKey('anthropicApiKey')]: 'v1:AAAA' })
    await expectSecretError(secrets.getSecret('anthropicApiKey'), 'DECRYPTION_FAILED')
    settingsStore.set({ [secretSettingsKey('anthropicApiKey')]: KEY })
    await expectSecretError(secrets.getSecret('anthropicApiKey'), 'DECRYPTION_FAILED')
  })

  it('rechaza valores vacíos, demasiado largos o con caracteres de control', async () => {
    const { secrets, settingsStore } = setup()
    for (const value of ['', '   ', 'a'.repeat(1025), 'abc\ndef', 'abc\u0000']) {
      await expectSecretError(secrets.setSecret('anthropicApiKey', value), 'INVALID_SECRET')
    }
    expect(settingsStore.get(secretSettingsKey('anthropicApiKey'))).toBeUndefined()
  })

  it('si la clave del sistema ha rotado, vuelve a cifrar y guarda', async () => {
    const { secrets, settingsStore, safeStorage, state } = setup()
    await secrets.setSecret('anthropicApiKey', KEY)
    state.shouldReEncrypt = true
    const set = vi.spyOn(settingsStore, 'set')
    expect(await secrets.getSecret('anthropicApiKey')).toBe(KEY)
    expect(safeStorage.encryptStringAsync).toHaveBeenCalledTimes(2)
    expect(set).toHaveBeenCalledOnce()
  })

  it('si volver a cifrar falla, devuelve el valor y avisa sin incluirlo', async () => {
    const { secrets, safeStorage, state, logger } = setup()
    await secrets.setSecret('anthropicApiKey', KEY)
    state.shouldReEncrypt = true
    safeStorage.encryptStringAsync.mockRejectedValueOnce(new Error(`fallo con ${KEY}`))
    expect(await secrets.getSecret('anthropicApiKey')).toBe(KEY)
    expect(logger.warn).toHaveBeenCalledOnce()
    expect(String(logger.warn.mock.calls[0]?.[0])).not.toContain(KEY)
  })

  it('los errores no contienen el secreto (ni en el mensaje ni en la causa)', async () => {
    const { safeStorage } = fakeSafeStorage()
    safeStorage.encryptStringAsync.mockRejectedValue(new Error(`fallo con ${KEY}`))
    const { secrets } = setup({ safeStorage })
    const error: unknown = await secrets.setSecret('anthropicApiKey', KEY).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'ENCRYPTION_UNAVAILABLE', secretName: 'anthropicApiKey' })
    expect(String(error)).not.toContain(KEY)
    expect((error as Error).cause).toBeUndefined()
    expect(JSON.stringify(error)).not.toContain(KEY)
  })

  describe('variables de entorno (solo en desarrollo)', () => {
    const env = {
      [SECRET_ENV_VARS.getSongBpmApiKey]: ' clave-del-entorno ',
      [SECRET_ENV_VARS.anthropicApiKey]: '   '
    }

    it('sin empaquetar, se usan si no hay secreto guardado', async () => {
      const { secrets } = setup({ isPackaged: false, env })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe('clave-del-entorno')
      expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(true)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('environment')
      // Vacía o solo espacios cuenta como no definida.
      expect(await secrets.getSecret('anthropicApiKey')).toBeUndefined()
      expect(await secrets.hasSecret('anthropicApiKey')).toBe(false)
    })

    it('sin empaquetar, el secreto guardado tiene prioridad', async () => {
      const { secrets } = setup({ isPackaged: false, env })
      await secrets.setSecret('getSongBpmApiKey', KEY)
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(KEY)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('stored')
      await secrets.deleteSecret('getSongBpmApiKey')
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe('clave-del-entorno')
    })

    it('empaquetada, nunca se leen', async () => {
      const { secrets } = setup({ isPackaged: true, env })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBeUndefined()
      expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(false)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBeNull()
    })

    it('leer del entorno no necesita cifrado', async () => {
      const unavailable = fakeSafeStorage({ available: false }).safeStorage
      const { secrets } = setup({ isPackaged: false, env, safeStorage: unavailable })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe('clave-del-entorno')
      expect(unavailable.isAsyncEncryptionAvailable).not.toHaveBeenCalled()
    })
  })

  describe('clave incluida en el build (ADR 0016)', () => {
    const BUNDLED = 'clave-incluida'
    const env = { [SECRET_ENV_VARS.getSongBpmApiKey]: 'clave-del-entorno' }

    it('sin guardada ni entorno, se usa la incluida', async () => {
      const { secrets } = setup({ bundled: { getSongBpmApiKey: ` ${BUNDLED} ` } })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(BUNDLED)
      expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(true)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('bundled')
      // Solo existe para GetSongBPM.
      expect(await secrets.getSecret('anthropicApiKey')).toBeUndefined()
      expect(await secrets.getSecretSource('anthropicApiKey')).toBeNull()
    })

    it('la guardada gana a la incluida, y al borrarla se vuelve a la incluida', async () => {
      const { secrets, settingsStore } = setup({ bundled: { getSongBpmApiKey: BUNDLED } })
      await secrets.setSecret('getSongBpmApiKey', KEY)
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(KEY)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('stored')
      await secrets.deleteSecret('getSongBpmApiKey')
      expect(settingsStore.get(secretSettingsKey('getSongBpmApiKey'))).toBeUndefined()
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(BUNDLED)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('bundled')
    })

    it('sin empaquetar, la variable de entorno gana a la incluida', async () => {
      const { secrets } = setup({ isPackaged: false, env, bundled: { getSongBpmApiKey: BUNDLED } })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe('clave-del-entorno')
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('environment')
    })

    it('empaquetada, se ignora el entorno y se usa la incluida', async () => {
      const { secrets } = setup({ isPackaged: true, env, bundled: { getSongBpmApiKey: BUNDLED } })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(BUNDLED)
      expect(await secrets.getSecretSource('getSongBpmApiKey')).toBe('bundled')
    })

    it('vacía o solo espacios cuenta como no incluida', async () => {
      for (const value of [undefined, '', '   ']) {
        const { secrets } = setup({ bundled: { getSongBpmApiKey: value } })
        expect(await secrets.getSecret('getSongBpmApiKey')).toBeUndefined()
        expect(await secrets.hasSecret('getSongBpmApiKey')).toBe(false)
      }
    })

    it('leer la incluida no necesita cifrado', async () => {
      const unavailable = fakeSafeStorage({ available: false }).safeStorage
      const { secrets } = setup({
        safeStorage: unavailable,
        bundled: { getSongBpmApiKey: BUNDLED }
      })
      expect(await secrets.getSecret('getSongBpmApiKey')).toBe(BUNDLED)
      expect(unavailable.isAsyncEncryptionAvailable).not.toHaveBeenCalled()
    })

    it('el tipo no admite la clave de Claude', () => {
      const deps: Partial<SecretStoreDeps> = {
        // @ts-expect-error La clave de Claude nunca se incluye en el build (ADR 0006).
        bundled: { anthropicApiKey: 'no' }
      }
      expect(deps.bundled).toBeDefined()
    })
  })

  it('funciona con cualquier SettingsStore (p. ej. el de reserva en memoria)', async () => {
    const backing = new Map<string, string>()
    const store: SettingsStore = {
      get: (key) => backing.get(key),
      set: (entries) => {
        for (const [key, value] of Object.entries(entries)) backing.set(key, value)
      },
      remove: (keys) => {
        for (const key of keys) backing.delete(key)
      }
    }
    const { safeStorage } = fakeSafeStorage()
    const secrets = createSecretStore({ store, safeStorage, isPackaged: true })
    await secrets.setSecret('anthropicApiKey', KEY)
    expect([...backing.keys()]).toEqual(['secrets.anthropicApiKey'])
  })
})
