import type { KeyHand } from '../piano/keyColor'
import { layoutKeyboard } from '../piano/keyboardLayout'

/**
 * Lo que se dibuja en la cascada y el teclado de P4 (ADR 0003 D4, SONA-67). Los
 * tiempos van en segundos; el origen lo pone quien da las notas.
 */
export interface StageNote {
  readonly midi: number
  readonly hand: KeyHand
  readonly start: number
  /** `null` mientras la tecla sigue pulsada. */
  readonly end: number | null
  /** Fuerza de la pulsación (1–127). Solo en lo que se toca. */
  readonly velocity?: number
}

export interface StageFrame {
  /** `up`: las notas nacen en su tecla y suben. `down`: caen y llegan a ella al sonar. */
  readonly direction: 'up' | 'down'
  /** El instante que está en la línea de las teclas. */
  readonly time: number
  readonly notes: readonly StageNote[]
  /** Teclas iluminadas. */
  readonly keys: ReadonlyMap<number, KeyHand>
  /** Teclas ya sueltas que el pedal mantiene sonando. */
  readonly sustained?: ReadonlySet<number>
}

/** Qué se ve en cada momento. */
export interface StageScene {
  /** `now`: segundos de `performance.now()`. */
  readonly frame: (now: number) => StageFrame
  /** `false` si no se mueve nada: el bucle se para hasta el próximo aviso. */
  readonly moving: (now: number) => boolean
}

/** Las 88 teclas. La cascada y el teclado usan las mismas, así que coinciden. */
export const KEYBOARD = layoutKeyboard()
export const KEYS_BY_MIDI = new Map(KEYBOARD.keys.map((key) => [key.midi, key]))

/** Lo que tarda, como mucho, una nota en recorrer la cascada. */
export const VISIBLE_SECONDS = 4
/** Con poca altura se ve menos tiempo, pero una nota corta sigue teniendo forma. */
const MIN_SPEED = 60

/** Píxeles por segundo para una cascada de ese alto. */
export function waterfallSpeed(height: number): number {
  return Math.max(MIN_SPEED, height / VISIBLE_SECONDS)
}

/** Teclas de las notas que suenan en `time`. */
export function soundingKeys(notes: readonly StageNote[], time: number): Map<number, KeyHand> {
  return new Map(
    notes
      .filter(({ start, end }) => start <= time && (end === null || time < end))
      .map(({ midi, hand }) => [midi, hand])
  )
}
