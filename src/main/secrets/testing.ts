import { vi } from 'vitest'
import type { AsyncSafeStorage } from './store'

/**
 * Doble de `safeStorage` para los tests: "cifra" con XOR y una cabecera, para
 * que el texto cifrado no contenga el original (ni en claro ni en base64).
 * `state.available = false` simula que el cifrado del sistema no está disponible.
 */
export function fakeSafeStorage(options: { available?: boolean } = {}) {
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
