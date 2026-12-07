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
      selectedId: 'fp30x',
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
      selectedId: 'fp30x',
      lastChange: { kind: 'connected', name: 'FP-30X' }
    })
    expect(listener).toHaveBeenCalledTimes(1)

    access.disconnect('fp30x')
    expect(store.getSnapshot()).toEqual({
      status: 'ready',
      inputs: [],
      selectedId: null,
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

  it('elige la primera entrada y permite cambiarla (SONA-32, CA1)', async () => {
    const access = createFakeMidiInputAccess([
      { id: 'fp30x', name: 'FP-30X' },
      { id: 'kbd', name: 'Teclado USB' }
    ])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'fp30x' })
    store.select('kbd')
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd', lastChange: null })
  })

  it('si se desconecta la elegida usa otra, lo anuncia y la recupera al volver', async () => {
    const access = createFakeMidiInputAccess([
      { id: 'fp30x', name: 'FP-30X' },
      { id: 'kbd', name: 'Teclado USB' }
    ])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    store.select('kbd')

    access.disconnect('kbd')
    expect(store.getSnapshot()).toMatchObject({
      selectedId: 'fp30x',
      lastChange: { kind: 'disconnected', name: 'Teclado USB' }
    })

    access.connect('kbd', 'Teclado USB')
    expect(store.getSnapshot()).toMatchObject({
      selectedId: 'kbd',
      lastChange: { kind: 'connected', name: 'Teclado USB' }
    })
  })

  it('anuncia una entrada nueva aunque no cambie la elegida', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    access.connect('kbd', 'Teclado USB')
    expect(store.getSnapshot()).toMatchObject({
      selectedId: 'fp30x',
      lastChange: { kind: 'connected', name: 'Teclado USB' }
    })
  })

  it('entrega los mensajes de la entrada elegida y solo la escucha mientras alguien quiera', async () => {
    const access = createFakeMidiInputAccess([
      { id: 'fp30x', name: 'FP-30X' },
      { id: 'kbd', name: 'Teclado USB' }
    ])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    expect(access.messageListenerCount('fp30x')).toBe(0)

    const listener = vi.fn()
    const unsubscribe = store.messages.subscribe(listener)
    expect(access.messageListenerCount('fp30x')).toBe(1)

    access.play('fp30x', [0x90, 60, 100], 12.5)
    access.play('kbd', [0x90, 62, 100])
    expect(listener).toHaveBeenCalledTimes(1)
    const [message] = listener.mock.calls[0] as [{ data: Uint8Array; timeStamp: number }]
    expect([...message.data]).toEqual([0x90, 60, 100])
    expect(message.timeStamp).toBe(12.5)

    // Al elegir otra entrada, se escucha esa y se suelta la anterior.
    store.select('kbd')
    expect(access.messageListenerCount('fp30x')).toBe(0)
    expect(access.messageListenerCount('kbd')).toBe(1)
    access.play('kbd', [0x90, 62, 100])
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    expect(access.messageListenerCount('kbd')).toBe(0)
  })

  it('al desconectar la entrada escuchada pasa a la siguiente', async () => {
    const access = createFakeMidiInputAccess([
      { id: 'fp30x', name: 'FP-30X' },
      { id: 'kbd', name: 'Teclado USB' }
    ])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    store.messages.subscribe(() => {})
    access.disconnect('fp30x')
    expect(access.messageListenerCount('fp30x')).toBe(0)
    expect(access.messageListenerCount('kbd')).toBe(1)
  })
})
