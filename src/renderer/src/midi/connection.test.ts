import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { createFakeMidiInputAccess, createFakeMidiPreferenceStorage } from '../test/midi'
import { err, ok } from '../test/sonaMock'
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
    void store.select('kbd')
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd', lastChange: null })
  })

  it('si se desconecta la elegida usa otra, lo anuncia y la recupera al volver', async () => {
    const access = createFakeMidiInputAccess([
      { id: 'fp30x', name: 'FP-30X' },
      { id: 'kbd', name: 'Teclado USB' }
    ])
    const store = createMidiConnectionStore(() => Promise.resolve(access))
    await start(store)
    void store.select('kbd')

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
    void store.select('kbd')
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

it('al cambiar de pantalla, el piano se sigue oyendo aunque el cierre termine después (SONA-67)', async () => {
  const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
  const store = createMidiConnectionStore(() => Promise.resolve(access))
  store.subscribe(() => {})
  await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'))

  const leave = store.messages.subscribe(() => {})
  const listener = vi.fn()
  leave()
  store.messages.subscribe(listener)
  // El cierre de la pantalla anterior termina ahora.
  await new Promise((resolve) => setTimeout(resolve))
  access.play('fp30x', [0x90, 60, 80])
  expect(listener).toHaveBeenCalledTimes(1)
})

describe('createMidiConnectionStore: piano preferido entre sesiones (SONA-48)', () => {
  const FP30X = { id: 'fp30x', name: 'FP-30X' }
  const KBD = { id: 'kbd', name: 'Teclado USB' }

  /** Deja que se resuelvan las promesas pendientes (lectura y guardado). */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  it('restaura el piano guardado por su id', async () => {
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const storage = createFakeMidiPreferenceStorage(KBD)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await vi.waitFor(() => expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd' }))
    await settle()
    expect(storage.saves).toEqual([])
  })

  it('si el id ha cambiado, lo reconoce por el nombre y guarda el id nuevo', async () => {
    const access = createFakeMidiInputAccess([FP30X, { id: 'kbd-2', name: 'Teclado USB' }])
    const storage = createFakeMidiPreferenceStorage(KBD)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await vi.waitFor(() => expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd-2' }))
    await settle()
    expect(storage.saves).toEqual([{ id: 'kbd-2', name: 'Teclado USB' }])
    expect(storage.saved).toEqual({ id: 'kbd-2', name: 'Teclado USB' })
  })

  it('no reconoce por el nombre un piano guardado sin nombre', async () => {
    const access = createFakeMidiInputAccess([FP30X, { id: 'otro', name: '' }])
    const storage = createFakeMidiPreferenceStorage({ id: 'sin-nombre', name: '' })
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'fp30x' })
    expect(storage.saves).toEqual([])
  })

  it('si el guardado no está conectado usa otro sin borrarlo y lo recupera al volver', async () => {
    const access = createFakeMidiInputAccess([FP30X])
    const storage = createFakeMidiPreferenceStorage(KBD)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', selectedId: 'fp30x' })
    expect(storage.saves).toEqual([])
    expect(storage.saved).toEqual(KBD)

    access.connect('kbd', 'Teclado USB')
    expect(store.getSnapshot()).toMatchObject({
      selectedId: 'kbd',
      lastChange: { kind: 'connected', name: 'Teclado USB' }
    })
  })

  it('al reconectarse con otro id lo recupera por el nombre y guarda el id nuevo', async () => {
    const access = createFakeMidiInputAccess([FP30X])
    const storage = createFakeMidiPreferenceStorage(KBD)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()

    access.connect('kbd-2', 'Teclado USB')
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd-2' })
    await settle()
    expect(storage.saved).toEqual({ id: 'kbd-2', name: 'Teclado USB' })
  })

  it('sin piano guardado (null) usa la primera entrada y no guarda nada', async () => {
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const storage = createFakeMidiPreferenceStorage(null)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'fp30x' })
    expect(storage.saves).toEqual([])
  })

  it('si no puede leer el guardado, sigue con la primera entrada y lo registra', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const store = createMidiConnectionStore(() => Promise.resolve(access), {
      getPreferredInput: () => Promise.resolve(err('INTERNAL')),
      setPreferredInput: () => Promise.reject(new Error('no se usa'))
    })
    await start(store)
    await settle()
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', selectedId: 'fp30x' })
    expect(consoleError).toHaveBeenCalled()
  })

  it('al elegir, guarda el id y el nombre', async () => {
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const storage = createFakeMidiPreferenceStorage(null)
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()

    await expect(store.select('kbd')).resolves.toBe(true)
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd' })
    expect(storage.saves).toEqual([KBD])
  })

  it('si guardar falla, la elección se aplica igual y select devuelve false', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const storage = createFakeMidiPreferenceStorage(null)
    storage.failSaves = true
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    await settle()

    await expect(store.select('kbd')).resolves.toBe(false)
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd' })
    expect(consoleError).toHaveBeenCalled()
  })

  it('si guardar rechaza, select devuelve false sin rechazar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const access = createFakeMidiInputAccess([FP30X, KBD])
    const store = createMidiConnectionStore(() => Promise.resolve(access), {
      getPreferredInput: () => Promise.resolve(ok(null)),
      setPreferredInput: () => Promise.reject(new Error('IPC caído'))
    })
    await start(store)
    await expect(store.select('kbd')).resolves.toBe(false)
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd' })
  })

  it('si el guardado llega después de la conexión, cambia a él', async () => {
    const access = createFakeMidiInputAccess([FP30X, KBD])
    let resolveLoad: (value: typeof KBD) => void = () => {}
    const storage = createFakeMidiPreferenceStorage()
    storage.getPreferredInput = () =>
      new Promise((resolve) => {
        resolveLoad = (value) => resolve(ok(value))
      })
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'fp30x' })

    resolveLoad(KBD)
    await vi.waitFor(() => expect(store.getSnapshot()).toMatchObject({ selectedId: 'kbd' }))
    expect(store.getSnapshot()).toMatchObject({ lastChange: null })
  })

  it('la elección de la usuaria gana al guardado que llega tarde', async () => {
    const access = createFakeMidiInputAccess([FP30X, KBD, { id: 'otro', name: 'Otro' }])
    let resolveLoad: (value: typeof KBD) => void = () => {}
    const storage = createFakeMidiPreferenceStorage()
    storage.getPreferredInput = () =>
      new Promise((resolve) => {
        resolveLoad = (value) => resolve(ok(value))
      })
    const store = createMidiConnectionStore(() => Promise.resolve(access), storage)
    await start(store)

    await store.select('otro')
    resolveLoad(KBD)
    await settle()
    expect(store.getSnapshot()).toMatchObject({ selectedId: 'otro' })
    expect(storage.saves).toEqual([{ id: 'otro', name: 'Otro' }])
  })
})
