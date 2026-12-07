/**
 * Geometría del teclado de piano, sin DOM: la usan el teclado en SVG de
 * Ajustes › Piano y, más adelante, el dibujo en Canvas de P4 (ADR 0003) o la
 * cascada, que necesitan saber dónde cae cada tecla.
 */

/** Tecla más grave y más aguda de un piano de 88 teclas: la0 (21) y do8 (108). */
export const PIANO_LOWEST = 21
export const PIANO_HIGHEST = 108

const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10])

export function isBlackKey(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(((midi % 12) + 12) % 12)
}

/** Medidas en unidades del dibujo (el SVG escala al ancho disponible). */
export interface KeyboardDimensions {
  whiteWidth: number
  whiteHeight: number
  blackWidth: number
  blackHeight: number
}

/** Proporciones parecidas a las de un piano real, algo más cortas para que quepa en pantalla. */
export const DEFAULT_KEYBOARD_DIMENSIONS: KeyboardDimensions = {
  whiteWidth: 24,
  whiteHeight: 120,
  blackWidth: 14,
  blackHeight: 76
}

export interface KeyGeometry {
  readonly midi: number
  readonly black: boolean
  readonly x: number
  readonly width: number
  readonly height: number
}

export interface KeyboardLayout {
  /** Primero las blancas y después las negras (las negras se dibujan encima). */
  readonly keys: readonly KeyGeometry[]
  readonly width: number
  readonly height: number
  readonly low: number
  readonly high: number
}

/**
 * Calcula la posición de cada tecla entre `low` y `high` (números MIDI,
 * incluidos). Si un extremo es una tecla negra, el teclado se amplía a la
 * blanca vecina para no cortarla.
 */
export function layoutKeyboard(
  low: number = PIANO_LOWEST,
  high: number = PIANO_HIGHEST,
  dimensions: KeyboardDimensions = DEFAULT_KEYBOARD_DIMENSIONS
): KeyboardLayout {
  if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) {
    throw new RangeError(`Rango de teclado no válido: ${low}–${high}`)
  }
  const first = isBlackKey(low) ? low - 1 : low
  const last = isBlackKey(high) ? high + 1 : high
  if (first < 0 || last > 127) throw new RangeError(`Rango de teclado no válido: ${low}–${high}`)

  const { whiteWidth, whiteHeight, blackWidth, blackHeight } = dimensions
  const whites: KeyGeometry[] = []
  const blacks: KeyGeometry[] = []
  let whiteIndex = 0
  for (let midi = first; midi <= last; midi++) {
    if (isBlackKey(midi)) {
      // Centrada sobre la separación entre las dos blancas vecinas.
      blacks.push({
        midi,
        black: true,
        x: whiteIndex * whiteWidth - blackWidth / 2,
        width: blackWidth,
        height: blackHeight
      })
    } else {
      whites.push({
        midi,
        black: false,
        x: whiteIndex * whiteWidth,
        width: whiteWidth,
        height: whiteHeight
      })
      whiteIndex += 1
    }
  }
  return {
    keys: [...whites, ...blacks],
    width: whiteIndex * whiteWidth,
    height: whiteHeight,
    low: first,
    high: last
  }
}
