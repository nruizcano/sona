import type { PreferredMidiInput } from '@shared/midi/preferredInput'
import type { MidiInputAccess } from '../midi/access'
import {
  createMidiConnectionStore,
  type MidiConnectionStore,
  type MidiPreferenceStorage
} from '../midi/connection'
import { err, ok } from './sonaMock'

/** Acceso MIDI falso (solo entradas), para simular conectar y desconectar el piano. */
export interface FakeMidiInputAccess extends MidiInputAccess {
  /** Conecta una entrada y avisa como haría el navegador (`statechange`). */
  connect(id: string, name: string): void
  /** Desconecta una entrada y avisa. */
  disconnect(id: string): void
  /**
   * Simula que la entrada recibe un mensaje (`midimessage`), con su marca de
   * tiempo (ADR 0011 D4: tomas reproducibles).
   */
  play(id: string, data: readonly number[], timeStamp?: number): void
  /** Cuántos oyentes de `midimessage` tiene la entrada (0 si nadie la escucha). */
  messageListenerCount(id: string): number
}

/**
 * Entrada MIDI falsa. Como en Chromium, el mismo objeto sigue en el mapa al
 * desconectarse (con `state: 'disconnected'`) y vuelve a `connected` al
 * reconectarse.
 */
class FakeMidiInput extends EventTarget {
  readonly type = 'input'
  state: MIDIPortDeviceState = 'connected'
  connection: MIDIPortConnectionState = 'closed'
  listeners = 0

  constructor(
    readonly id: string,
    public name: string
  ) {
    super()
  }

  override addEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: AddEventListenerOptions | boolean
  ): void {
    if (type === 'midimessage' && callback) {
      this.listeners += 1
      // Web MIDI abre el puerto al añadir el primer oyente de `midimessage`.
      this.connection = 'open'
    }
    super.addEventListener(type, callback, options)
  }

  override removeEventListener(
    type: string,
    callback: EventListenerOrEventListenerObject | null,
    options?: EventListenerOptions | boolean
  ): void {
    if (type === 'midimessage' && callback) this.listeners = Math.max(0, this.listeners - 1)
    super.removeEventListener(type, callback, options)
  }

  open(): Promise<this> {
    this.connection = 'open'
    return Promise.resolve(this)
  }

  /** Como en Chromium, no se cierra en el acto, aunque se vuelva a escuchar antes. */
  async close(): Promise<this> {
    await Promise.resolve()
    this.connection = 'closed'
    return this
  }
}

/** `MIDIMessageEvent` no existe en jsdom: un `Event` con `data` y `timeStamp`. */
function midiMessageEvent(data: readonly number[], timeStamp: number): Event {
  const event = new Event('midimessage')
  Object.defineProperty(event, 'data', { value: Uint8Array.from(data) })
  Object.defineProperty(event, 'timeStamp', { value: timeStamp })
  return event
}

export function createFakeMidiInputAccess(
  initial: readonly { id: string; name: string }[] = []
): FakeMidiInputAccess {
  const ports = new Map<string, FakeMidiInput>()
  const listeners = new Set<(input: MIDIInput) => void>()

  const asInput = (port: FakeMidiInput): MIDIInput => port as unknown as MIDIInput

  const notify = (port: FakeMidiInput): void => {
    for (const listener of listeners) listener(asInput(port))
  }

  for (const { id, name } of initial) ports.set(id, new FakeMidiInput(id, name))

  const inputs = new Map<string, MIDIInput>()
  const syncInputs = (): void => {
    inputs.clear()
    for (const [id, port] of ports) inputs.set(id, asInput(port))
  }
  syncInputs()

  return {
    get inputs() {
      return inputs
    },
    onInputStateChange(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    connect(id, name) {
      const port = ports.get(id) ?? new FakeMidiInput(id, name)
      port.name = name
      port.state = 'connected'
      ports.set(id, port)
      syncInputs()
      notify(port)
    },
    disconnect(id) {
      const port = ports.get(id)
      if (!port) return
      // Chromium deja el puerto en el mapa con `state: 'disconnected'`.
      port.state = 'disconnected'
      notify(port)
    },
    play(id, data, timeStamp = performance.now()) {
      const port = ports.get(id)
      // Con el puerto cerrado no llegan mensajes, aunque haya oyentes.
      if (port?.state !== 'connected' || port.connection !== 'open') return
      port.dispatchEvent(midiMessageEvent(data, timeStamp))
    },
    messageListenerCount(id) {
      return ports.get(id)?.listeners ?? 0
    }
  }
}

/**
 * Almacén de conexión MIDI para tests. Sin argumento, se comporta como jsdom:
 * sin Web MIDI (`unsupported`). Con un acceso falso, `ready`. Sin `storage`,
 * no hay piano guardado y elegir no guarda nada.
 */
export function createTestMidiStore(
  access?: MidiInputAccess | (() => Promise<MidiInputAccess>),
  storage: MidiPreferenceStorage | null = null
): MidiConnectionStore {
  if (typeof access === 'function') return createMidiConnectionStore(access, storage)
  if (access) return createMidiConnectionStore(() => Promise.resolve(access), storage)
  // El acceso real: en jsdom no hay `navigator.requestMIDIAccess`.
  return createMidiConnectionStore(undefined, storage)
}

/** `window.sona.midi` falso para el piano preferido (SONA-48). */
export interface FakeMidiPreferenceStorage extends MidiPreferenceStorage {
  /** Se puede sustituir, p. ej. para que la lectura llegue tarde. */
  getPreferredInput: MidiPreferenceStorage['getPreferredInput']
  /** Lo guardado ahora mismo (lo que devolvería `getPreferredInput`). */
  saved: PreferredMidiInput | null
  /** Cada llamada a `setPreferredInput`, en orden. */
  readonly saves: (PreferredMidiInput | null)[]
  /** Si es `true`, `setPreferredInput` devuelve `INTERNAL` y no guarda. */
  failSaves: boolean
}

export function createFakeMidiPreferenceStorage(
  initial: PreferredMidiInput | null = null
): FakeMidiPreferenceStorage {
  const storage: FakeMidiPreferenceStorage = {
    saved: initial,
    saves: [],
    failSaves: false,
    getPreferredInput: () => Promise.resolve(ok(storage.saved)),
    setPreferredInput: ({ input }) => {
      storage.saves.push(input)
      if (storage.failSaves) return Promise.resolve(err('INTERNAL'))
      storage.saved = input
      return Promise.resolve(ok(input))
    }
  }
  return storage
}
