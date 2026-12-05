import * as z from 'zod'
import { describe, expect, it, vi, type Mock } from 'vitest'
import type { IpcLogger } from './dispatch'
import { createEmitter, createEmitterFor } from './emit'

const schemas = {
  'ai:spendChanged': { payload: z.object({ monthUsd: z.number() }) }
}

type SendFn = (channel: string, ...args: unknown[]) => void

function fakeContents(destroyed = false): { send: Mock<SendFn>; isDestroyed: () => boolean } {
  return { send: vi.fn<SendFn>(), isDestroyed: () => destroyed }
}

describe('createEmitterFor', () => {
  it('envía el evento a la ventana principal', () => {
    const contents = fakeContents()
    const emit = createEmitterFor(schemas, () => contents, { validatePayload: true })
    expect(emit('ai:spendChanged', { monthUsd: 1.5 })).toBe(true)
    expect(contents.send).toHaveBeenCalledWith('ai:spendChanged', { monthUsd: 1.5 })
  })

  it('en modo estricto no envía un payload que no cumple el contrato', () => {
    const contents = fakeContents()
    const logger: IpcLogger = { warn: vi.fn(), error: vi.fn() }
    const emit = createEmitterFor(schemas, () => contents, { validatePayload: true, logger })
    expect(emit('ai:spendChanged', { monthUsd: 'mucho' })).toBe(false)
    expect(contents.send).not.toHaveBeenCalled()
    expect(logger.error).toHaveBeenCalledOnce()
  })

  it('no falla si no hay ventana o está destruida', () => {
    const emitNoWindow = createEmitterFor(schemas, () => null, { validatePayload: true })
    expect(emitNoWindow('ai:spendChanged', { monthUsd: 1 })).toBe(false)
    const destroyed = fakeContents(true)
    const emitDestroyed = createEmitterFor(schemas, () => destroyed, { validatePayload: true })
    expect(emitDestroyed('ai:spendChanged', { monthUsd: 1 })).toBe(false)
    expect(destroyed.send).not.toHaveBeenCalled()
  })
})

describe('createEmitter', () => {
  it('se crea con el contrato real', () => {
    expect(typeof createEmitter(() => null, { validatePayload: true })).toBe('function')
  })
})
