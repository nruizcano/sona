import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createFakeMidiInputAccess } from '../test/midi'
import { MidiSysexEnabledError } from './access'
import { createMidiConnectionStore, type MidiConnectionStore } from './connection'

const stores: MidiConnectionStore[] = []

/** Crea el almacén, se suscribe (eso arranca la petición) y espera a que responda. */
async function start(store: MidiConnectionStore): Promise<Mock<() => void>> {
  stores.push(store)
  const listener = vi.fn<() => void>()
  store.subscribe(listener)
  await vi.waitFor(() => expect(store.getSnapshot().status).not.toBe('pending'))
  return listener
}

afterEach(() => {
  for (const store of stores.splice(0)) store.dispose()
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

describe('createMidiConnectionStore', () => {
  it('empieza en pending y no pide acceso hasta que alguien se suscribe', () => {
    const request = vi.fn(() => Promise.resolve(createFakeMidiInputAccess()))
    const store = createMidiConnectionStore(request)
    stores.push(store)
    expect(store.getSnapshot()).toEqual({ status: 'pending' })
    expect(request).not.toHaveBeenCalled()
    store.subscribe(() => {})
    store.subscribe(() => {})
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('sin Web MIDI (jsdom) queda en unsupported', async () => {
    const store = createMidiConnectionStore()
    await start(store)
    expect(store.getSnapshot()).toEqual({ status: 'unsupported' })
  })

  it('con el permiso denegado queda en denied', async () => {
    const store = createMidiConnectionStore(() =>
      Promise.reject(new DOMException('denegado', 'NotAllowedError'))
    )
    await start(store)
    expect(store.getSnapshot()).toEqual({ status: 'denied' })
  })

  it('con otro fallo queda en error y lo registra', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = createMidiConnectionStore(() => Promise.reject(new MidiSysexEnabledError()))
    await start(store)
    expect(store.getSnapshot()).toEqual({ status: 'error' })
    expect(consoleError).toHaveBeenCalled()
  })

  it('lista las entradas conectadas sin anunciar el estado inicial', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    expect(store.getSnapshot()).toEqual({
      status: 'ready',
      inputs: [{ id: 'fp30x', name: 'FP-30X' }],
      lastChange: null
    })
  })

  it('se actualiza al conectar y desconectar, y guarda el último cambio', async () => {
    const access = createFakeMidiInputAccess()
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    const listener = await start(store)
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', inputs: [] })
    listener.mockClear()

    access.connect('fp30x', 'FP-30X')
    expect(store.getSnapshot()).toEqual({
      status: 'ready',
      inputs: [{ id: 'fp30x', name: 'FP-30X' }],
      lastChange: { kind: 'connected', name: 'FP-30X' }
    })
    expect(listener).toHaveBeenCalledTimes(1)

    access.disconnect('fp30x')
    expect(store.getSnapshot()).toEqual({
      status: 'ready',
      inputs: [],
      lastChange: { kind: 'disconnected', name: 'FP-30X' }
    })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('no avisa si el aviso del navegador no cambia las entradas', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    const listener = await start(store)
    listener.mockClear()
    const before = store.getSnapshot()

    access.connect('fp30x', 'FP-30X')
    expect(store.getSnapshot()).toBe(before)
    expect(listener).not.toHaveBeenCalled()
  })

  it('tras dispose deja de escuchar al navegador', async () => {
    const access = createFakeMidiInputAccess()
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    const before = store.getSnapshot()
    store.dispose()
    access.connect('fp30x', 'FP-30X')
    expect(store.getSnapshot()).toBe(before)
  })
})
