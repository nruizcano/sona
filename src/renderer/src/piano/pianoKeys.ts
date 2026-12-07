import type { MidiEvent } from '../midi/messages'

/**
 * Teclas que suenan a partir de los mensajes MIDI: las pulsadas y, con el
 * pedal de resonancia pisado, las que se han soltado pero siguen sonando.
 * Es un *reducer* puro (`useReducer` o un bucle de dibujo).
 */
export interface PianoKeysState {
  /** Teclas pulsadas ahora mismo. */
  readonly down: ReadonlySet<number>
  /** Teclas soltadas que el pedal mantiene. */
  readonly sustained: ReadonlySet<number>
  /** Pedal de resonancia pisado. */
  readonly pedal: boolean
  /** Última nota atacada (para el resumen accesible). */
  readonly lastNote: { readonly note: number; readonly velocity: number } | null
}

export const INITIAL_PIANO_KEYS: PianoKeysState = {
  down: new Set(),
  sustained: new Set(),
  pedal: false,
  lastNote: null
}

function withNote(set: ReadonlySet<number>, note: number): ReadonlySet<number> {
  if (set.has(note)) return set
  const next = new Set(set)
  next.add(note)
  return next
}

function withoutNote(set: ReadonlySet<number>, note: number): ReadonlySet<number> {
  if (!set.has(note)) return set
  const next = new Set(set)
  next.delete(note)
  return next
}

export function pianoKeysReducer(state: PianoKeysState, event: MidiEvent): PianoKeysState {
  switch (event.type) {
    case 'noteOn':
      return {
        ...state,
        down: withNote(state.down, event.note),
        sustained: withoutNote(state.sustained, event.note),
        lastNote: { note: event.note, velocity: event.velocity }
      }
    case 'noteOff':
      if (!state.down.has(event.note)) return state
      return {
        ...state,
        down: withoutNote(state.down, event.note),
        sustained: state.pedal ? withNote(state.sustained, event.note) : state.sustained
      }
    case 'sustain':
      if (event.down === state.pedal) return state
      return event.down
        ? { ...state, pedal: true }
        : { ...state, pedal: false, sustained: new Set() }
    case 'allNotesOff':
      return { ...state, down: new Set(), sustained: new Set() }
  }
}

/** Teclas que suenan: pulsadas o mantenidas por el pedal. */
export function soundingNotes(state: PianoKeysState): ReadonlySet<number> {
  if (state.sustained.size === 0) return state.down
  return new Set([...state.down, ...state.sustained])
}
