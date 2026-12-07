import type { MidiInputAccess } from '../midi/access'
import { createMidiConnectionStore, type MidiConnectionStore } from '../midi/connection'

/** Acceso MIDI falso (solo entradas), para simular conectar y desconectar el piano. */
export interface FakeMidiInputAccess extends MidiInputAccess {
  /** Conecta una entrada y avisa como haría el navegador (`statechange`). */
  connect(id: string, name: string): void
  /** Desconecta una entrada y avisa. */
  disconnect(id: string): void
}

export function createFakeMidiInputAccess(
  initial: readonly { id: string; name: string }[] = []
): FakeMidiInputAccess {
  const inputs = new Map<string, MIDIInput>()
  const listeners = new Set<(input: MIDIInput) => void>()

  const port = (id: string, name: string, state: MIDIPortDeviceState): MIDIInput =>
    ({ id, name, type: 'input', state, connection: 'closed' }) as unknown as MIDIInput

  const notify = (input: MIDIInput): void => {
    for (const listener of listeners) listener(input)
  }

  for (const { id, name } of initial) inputs.set(id, port(id, name, 'connected'))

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
      const input = port(id, name, 'connected')
      inputs.set(id, input)
      notify(input)
    },
    disconnect(id) {
      const previous = inputs.get(id)
      if (!previous) return
      // Chromium deja el puerto en el mapa con `state: 'disconnected'`.
      const input = port(id, previous.name ?? id, 'disconnected')
      inputs.set(id, input)
      notify(input)
    }
  }
}

/**
 * Almacén de conexión MIDI para tests. Sin argumento, se comporta como jsdom:
 * sin Web MIDI (`unsupported`). Con un acceso falso, `ready`.
 */
export function createTestMidiStore(
  access?: MidiInputAccess | (() => Promise<MidiInputAccess>)
): MidiConnectionStore {
  if (typeof access === 'function') return createMidiConnectionStore(access)
  if (access) return createMidiConnectionStore(() => Promise.resolve(access))
  // El acceso real: en jsdom no hay `navigator.requestMIDIAccess`.
  return createMidiConnectionStore()
}
