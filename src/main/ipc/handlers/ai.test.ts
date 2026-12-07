import { describe, expect, it, vi } from 'vitest'
import type { IpcChannel } from '@shared/ipc/channels'
import type { AnthropicKeyTester, KeyTestResult } from '../../ai/keyTester'
import { createSecretStore, secretSettingsKey, type SecretStoreDeps } from '../../secrets/store'
import { fakeSafeStorage } from '../../secrets/testing'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createAiHandlers } from './ai'

/** Claves de prueba (no son reales). */
const KEY = 'sk-ant-api03-test-0123456789abcdef'
const OTHER_KEY = 'sk-ant-api03-other-fedcba9876543210'
const ENV_KEY = 'sk-ant-api03-env-00000000'

const STORED_KEY_SETTING = secretSettingsKey('anthropicApiKey')

function setup(
  options: {
    test?: (apiKey: string) => Promise<KeyTestResult>
    secrets?: Partial<SecretStoreDeps>
  } = {}
) {
  const fake = fakeSafeStorage()
  const settingsStore = createMemorySettingsStore()
  const secrets = createSecretStore({
    store: settingsStore,
    safeStorage: fake.safeStorage,
    isPackaged: true,
    logger: { warn: vi.fn() },
    ...options.secrets
  })
  const testKey = vi.fn<AnthropicKeyTester>(options.test ?? (() => Promise.resolve({ ok: true })))
  const logger = { warn: vi.fn(), error: vi.fn() }
  const handlers = failingHandlers(createAiHandlers({ secrets, testKey }))
  const call = (channel: IpcChannel, ...args: unknown[]) =>
    dispatch(channel, args, handlers, { validateOutput: true, logger })
  return { call, secrets, settingsStore, testKey, logger, ...fake }
}

/** Comprueba que un resultado (y lo registrado) no contiene ninguna de las claves. */
function expectNoKey(value: unknown, ...keys: string[]) {
  const text = JSON.stringify(value)
  for (const key of keys) expect(text).not.toContain(key)
}

describe('ai:getKeyStatus', () => {
  it('sin clave: no configurada (CA3)', async () => {
    const { call } = setup()
    await expect(call('ai:getKeyStatus')).resolves.toEqual({
      ok: true,
      value: { configured: false, source: null }
    })
  })

  it('en desarrollo, la del entorno cuenta como configurada', async () => {
    const { call } = setup({
      secrets: { isPackaged: false, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    await expect(call('ai:getKeyStatus')).resolves.toEqual({
      ok: true,
      value: { configured: true, source: 'environment' }
    })
  })

  it('empaquetada, la variable de entorno no se lee', async () => {
    const { call } = setup({
      secrets: { isPackaged: true, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    await expect(call('ai:getKeyStatus')).resolves.toMatchObject({
      value: { configured: false, source: null }
    })
  })

  it('no descifra la clave para dar el estado', async () => {
    const { call, safeStorage } = setup()
    await call('ai:setKey', { apiKey: KEY })
    safeStorage.decryptStringAsync.mockClear()
    await call('ai:getKeyStatus')
    expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled()
  })
})

describe('ai:setKey', () => {
  it('cifra y guarda la clave (sin espacios) y devuelve el estado, nunca la clave (CA2)', async () => {
    const { call, secrets, settingsStore } = setup()
    const result = await call('ai:setKey', { apiKey: `  ${KEY} ` })
    expect(result).toEqual({ ok: true, value: { configured: true, source: 'stored' } })
    expectNoKey(result, KEY)
    // Guardada cifrada, nunca en claro.
    const stored = settingsStore.get(STORED_KEY_SETTING)
    expect(stored).toMatch(/^v1:/)
    expect(stored).not.toContain(KEY)
    await expect(secrets.getSecret('anthropicApiKey')).resolves.toBe(KEY)
  })

  it('sustituye a la anterior', async () => {
    const { call, secrets } = setup()
    await call('ai:setKey', { apiKey: KEY })
    await call('ai:setKey', { apiKey: OTHER_KEY })
    await expect(secrets.getSecret('anthropicApiKey')).resolves.toBe(OTHER_KEY)
  })

  it('la guardada gana a la del entorno', async () => {
    const { call } = setup({
      secrets: { isPackaged: false, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    await expect(call('ai:setKey', { apiKey: KEY })).resolves.toEqual({
      ok: true,
      value: { configured: true, source: 'stored' }
    })
  })

  it('cifrado no disponible → ENCRYPTION_UNAVAILABLE y no guarda nada', async () => {
    const { call, settingsStore, state } = setup()
    state.available = false
    const result = await call('ai:setKey', { apiKey: KEY })
    expect(result).toMatchObject({ ok: false, error: { code: 'ENCRYPTION_UNAVAILABLE' } })
    expectNoKey(result, KEY)
    expect(settingsStore.get(STORED_KEY_SETTING)).toBeUndefined()
  })

  it.each([
    [{ apiKey: '' }],
    [{ apiKey: '   ' }],
    [{ apiKey: `${KEY}\n` + 'x' }],
    [{ apiKey: 'x'.repeat(1025) }],
    [{ apiKey: KEY, name: 'getSongBpmApiKey' }],
    [{}],
    [KEY]
  ])('rechaza %j sin guardar nada y sin devolver lo recibido', async (input) => {
    const { call, settingsStore } = setup()
    const result = await call('ai:setKey', input)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expectNoKey(result, KEY)
    expect(settingsStore.get(STORED_KEY_SETTING)).toBeUndefined()
  })
})

describe('ai:deleteKey', () => {
  it('borra la guardada y devuelve el estado', async () => {
    const { call, settingsStore } = setup()
    await call('ai:setKey', { apiKey: KEY })
    await expect(call('ai:deleteKey')).resolves.toEqual({
      ok: true,
      value: { configured: false, source: null }
    })
    expect(settingsStore.get(STORED_KEY_SETTING)).toBeUndefined()
  })

  it('sin clave guardada no falla', async () => {
    const { call } = setup()
    await expect(call('ai:deleteKey')).resolves.toMatchObject({ ok: true })
  })

  it('en desarrollo, después sigue valiendo la del entorno', async () => {
    const { call } = setup({
      secrets: { isPackaged: false, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    await call('ai:setKey', { apiKey: KEY })
    await expect(call('ai:deleteKey')).resolves.toEqual({
      ok: true,
      value: { configured: true, source: 'environment' }
    })
  })
})

describe('ai:testKey', () => {
  it('sin clave → NO_API_KEY sin tocar la red', async () => {
    const { call, testKey } = setup()
    await expect(call('ai:testKey', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'NO_API_KEY' }
    })
    expect(testKey).not.toHaveBeenCalled()
  })

  it('{}: prueba la guardada (descifrada) y devuelve null', async () => {
    const { call, testKey } = setup()
    await call('ai:setKey', { apiKey: KEY })
    await expect(call('ai:testKey', {})).resolves.toEqual({ ok: true, value: null })
    expect(testKey).toHaveBeenCalledExactlyOnceWith(KEY)
  })

  it('{}: en desarrollo, prueba la del entorno', async () => {
    const { call, testKey } = setup({
      secrets: { isPackaged: false, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    await expect(call('ai:testKey', {})).resolves.toEqual({ ok: true, value: null })
    expect(testKey).toHaveBeenCalledExactlyOnceWith(ENV_KEY)
  })

  it('{ apiKey }: prueba esa (sin espacios) sin guardarla, aunque haya otra guardada', async () => {
    const { call, testKey, secrets } = setup()
    await call('ai:setKey', { apiKey: OTHER_KEY })
    await expect(call('ai:testKey', { apiKey: ` ${KEY} ` })).resolves.toEqual({
      ok: true,
      value: null
    })
    expect(testKey).toHaveBeenCalledExactlyOnceWith(KEY)
    await expect(secrets.getSecret('anthropicApiKey')).resolves.toBe(OTHER_KEY)
  })

  it('{ apiKey } no necesita el cifrado', async () => {
    const { call, state } = setup()
    state.available = false
    await expect(call('ai:testKey', { apiKey: KEY })).resolves.toEqual({ ok: true, value: null })
  })

  it.each([
    'INVALID_API_KEY',
    'CREDIT_EXHAUSTED',
    'NETWORK_ERROR',
    'SERVICE_UNAVAILABLE',
    'RATE_LIMITED'
  ] as const)('la prueba falla con %s → mismo código, sin la clave', async (code) => {
    const { call, logger } = setup({ test: () => Promise.resolve({ ok: false, code }) })
    await call('ai:setKey', { apiKey: KEY })
    for (const input of [{}, { apiKey: OTHER_KEY }]) {
      const result = await call('ai:testKey', input)
      expect(result).toMatchObject({ ok: false, error: { code } })
      expectNoKey(result, KEY, OTHER_KEY)
    }
    // Todos los códigos están declarados en el canal: dispatch no avisa.
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('cifrado no disponible al leer la guardada → ENCRYPTION_UNAVAILABLE sin tocar la red', async () => {
    const { call, state, testKey } = setup()
    await call('ai:setKey', { apiKey: KEY })
    state.available = false
    await expect(call('ai:testKey', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'ENCRYPTION_UNAVAILABLE' }
    })
    expect(testKey).not.toHaveBeenCalled()
  })

  it('guardada pero imposible de descifrar → INVALID_API_KEY (hay que volver a introducirla)', async () => {
    const { call, settingsStore, testKey } = setup()
    settingsStore.set({ [STORED_KEY_SETTING]: 'v1:' + Buffer.from('basura').toString('base64') })
    await expect(call('ai:testKey', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_API_KEY' }
    })
    expect(testKey).not.toHaveBeenCalled()
  })

  it('un fallo inesperado del probador → INTERNAL, sin la clave ni el mensaje original', async () => {
    const { call, logger } = setup({ test: () => Promise.reject(new Error(`boom ${KEY}`)) })
    const result = await call('ai:testKey', { apiKey: KEY })
    expect(result).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Error interno' } })
    expect(logger.error).toHaveBeenCalledOnce()
  })

  it.each([
    [undefined],
    [null],
    [{ apiKey: '' }],
    [{ apiKey: 'a\tb' }],
    [{ apiKey: KEY, save: true }]
  ])('rechaza %j sin tocar la red', async (input) => {
    const { call, testKey } = setup()
    const result = await call('ai:testKey', input)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expectNoKey(result, KEY)
    expect(testKey).not.toHaveBeenCalled()
  })
})

describe('ninguna respuesta de ai:* contiene la clave (CA2)', () => {
  it('ni guardada ni del entorno', async () => {
    const { call } = setup({
      secrets: { isPackaged: false, env: { SONA_ANTHROPIC_API_KEY: ENV_KEY } }
    })
    const results = [
      await call('ai:setKey', { apiKey: KEY }),
      await call('ai:getKeyStatus'),
      await call('ai:testKey', {}),
      await call('ai:testKey', { apiKey: OTHER_KEY }),
      await call('ai:deleteKey'),
      await call('ai:getKeyStatus'),
      await call('ai:testKey', {})
    ]
    expectNoKey(results, KEY, OTHER_KEY, ENV_KEY)
  })
})
