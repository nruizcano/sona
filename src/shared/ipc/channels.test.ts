import { describe, expect, it } from 'vitest'
import {
  ALL_IPC_CHANNELS,
  ALL_IPC_EVENTS,
  IPC_CHANNELS,
  IPC_EVENTS,
  type ChannelMap,
  eventListenerName,
  isIpcChannel,
  isIpcEvent
} from './channels'

describe('canales IPC', () => {
  it('no repite nombres entre canales y eventos', () => {
    const all = [...ALL_IPC_CHANNELS, ...ALL_IPC_EVENTS]
    expect(new Set(all).size).toBe(all.length)
  })

  it('cada canal y evento sigue el formato <dominio>:<acción> y coincide con su clave', () => {
    const maps: readonly ChannelMap[] = [IPC_CHANNELS, IPC_EVENTS]
    for (const map of maps) {
      for (const [domain, actions] of Object.entries(map)) {
        // Letras y dígitos (`i18n`), empezando por minúscula.
        expect(domain).toMatch(/^[a-z][a-zA-Z0-9]*$/)
        for (const [action, channel] of Object.entries(actions)) {
          expect(action).toMatch(/^[a-z][a-zA-Z]*$/)
          expect(channel).toBe(`${domain}:${action}`)
        }
      }
    }
  })

  it('reconoce los canales conocidos y rechaza el resto', () => {
    expect(isIpcChannel(IPC_CHANNELS.app.getVersion)).toBe(true)
    expect(isIpcChannel('app:unknown')).toBe(false)
    expect(isIpcChannel(42)).toBe(false)
    expect(isIpcChannel(undefined)).toBe(false)
    expect(isIpcEvent(IPC_CHANNELS.app.getVersion)).toBe(false)
  })

  it('nombra los métodos de suscripción como on<Hecho>', () => {
    expect(eventListenerName('spendChanged')).toBe('onSpendChanged')
    expect(eventListenerName('fillProgress')).toBe('onFillProgress')
  })
})
