import { describe, expect, it } from 'vitest'
import { ALL_IPC_CHANNELS, IPC_CHANNELS, isIpcChannel } from './ipc'

describe('contrato IPC', () => {
  it('no repite nombres de canal', () => {
    expect(new Set(ALL_IPC_CHANNELS).size).toBe(ALL_IPC_CHANNELS.length)
  })

  it('cada canal sigue el formato <dominio>:<acción> y coincide con su clave', () => {
    for (const [domain, actions] of Object.entries(IPC_CHANNELS)) {
      for (const [action, channel] of Object.entries(actions)) {
        expect(channel).toBe(`${domain}:${action}`)
      }
    }
  })

  it('reconoce los canales conocidos y rechaza el resto', () => {
    expect(isIpcChannel(IPC_CHANNELS.app.getVersion)).toBe(true)
    expect(isIpcChannel('app:unknown')).toBe(false)
    expect(isIpcChannel(42)).toBe(false)
    expect(isIpcChannel(undefined)).toBe(false)
  })
})
