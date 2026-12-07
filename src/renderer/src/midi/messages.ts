/**
 * Mensajes MIDI de entrada (ADR 0011 D4): una interfaz pequeña
 * (`MidiInputSource`) que entrega los mensajes con su `timeStamp`, y el
 * análisis puro de los bytes. Sona solo **escucha**: aquí no hay nada para
 * enviar (ADR 0010 D7).
 */

/** Mensaje MIDI recibido, tal como llega del navegador. */
export interface MidiMessage {
  readonly data: Uint8Array
  /** Marca de tiempo del navegador (ms, `performance.now()`). */
  readonly timeStamp: number
}

/** Fuente de mensajes MIDI (la entrada elegida). Devuelve la función para darse de baja. */
export interface MidiInputSource {
  subscribe(listener: (message: MidiMessage) => void): () => void
}

/** Lo que entiende Sona de un mensaje: notas, pedal de resonancia y "todas las notas fuera". */
export type MidiEvent =
  | { readonly type: 'noteOn'; readonly note: number; readonly velocity: number }
  | { readonly type: 'noteOff'; readonly note: number }
  | { readonly type: 'sustain'; readonly down: boolean }
  | { readonly type: 'allNotesOff' }

const NOTE_OFF = 0x80
const NOTE_ON = 0x90
const CONTROL_CHANGE = 0xb0
/** Pedal de resonancia (CC 64): pisado con un valor de 64 o más. */
const CC_SUSTAIN = 64
const CC_ALL_SOUND_OFF = 120
const CC_ALL_NOTES_OFF = 123

/**
 * Interpreta un mensaje MIDI de canal (cualquier canal). Devuelve `null` para
 * lo que no interesa (*active sensing*, reloj, SysEx, otros controles…).
 * Un *note on* con velocidad 0 es un *note off* (lo usan muchos teclados).
 */
export function parseMidiMessage(data: ArrayLike<number>): MidiEvent | null {
  const status = data[0]
  if (status === undefined || data.length < 3) return null
  const kind = status & 0xf0
  const first = (data[1] ?? 0) & 0x7f
  const second = (data[2] ?? 0) & 0x7f
  switch (kind) {
    case NOTE_ON:
      return second === 0
        ? { type: 'noteOff', note: first }
        : { type: 'noteOn', note: first, velocity: second }
    case NOTE_OFF:
      return { type: 'noteOff', note: first }
    case CONTROL_CHANGE:
      if (first === CC_SUSTAIN) return { type: 'sustain', down: second >= 64 }
      if (first === CC_ALL_SOUND_OFF || first === CC_ALL_NOTES_OFF) return { type: 'allNotesOff' }
      return null
    default:
      return null
  }
}
