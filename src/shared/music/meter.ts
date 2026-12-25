import { fraction, type Fraction } from '../domain/fraction'
import { beatUnitOf, type TimeSignature } from '../domain/score'

/**
 * Estructura métrica de un compás (`docs/musica/notacion-mvp.md` §2.1), medida en
 * *ticks*: enteros de 1/128 de redonda, que bastan para una semifusa con puntillo.
 */
export const TICKS_PER_WHOLE = 128

export interface Meter {
  /** Lo que dura el compás completo. */
  length: number
  /** Compás compuesto: 6/8, 9/8, 12/8, 6/4… */
  compound: boolean
  /** Lo que cuenta el denominador: negra en 3/4, corchea en 6/8 y 7/8. */
  unit: number
  /**
   * Dónde empieza cada grupo que tiene que verse, y el final del compás: las dos
   * mitades en 4/4, cada negra con puntillo en 6/8, 2+2+3 en 7/8.
   */
  groups: number[]
}

/** Agrupación por defecto, en unidades del denominador. */
function defaultGrouping(beats: number, compound: boolean): number[] {
  if (compound) return Array.from({ length: beats / 3 }, () => 3)
  if (beats <= 3) return [beats]
  if (beats === 5) return [3, 2]
  // De dos en dos; si son impares, el último es de tres: 4 = 2+2, 7 = 2+2+3.
  const twos = Array.from({ length: Math.floor(beats / 2) }, () => 2)
  if (beats % 2 === 1) twos[twos.length - 1] = 3
  return twos
}

export function meterOf(time: TimeSignature): Meter {
  const unit = TICKS_PER_WHOLE / time.beatType
  const compound = beatUnitOf(time).dots === 1
  const groups = [0]
  for (const size of time.grouping ?? defaultGrouping(time.beats, compound)) {
    groups.push(groups[groups.length - 1]! + size * unit)
  }
  return { length: time.beats * unit, compound, unit, groups }
}

/** Fracción de redonda en *ticks*. Lanza si no cae en uno, como un trozo de tresillo. */
export function toTicks({ n, d }: Fraction): number {
  const ticks = (n * TICKS_PER_WHOLE) / d
  if (!Number.isInteger(ticks)) throw new RangeError(`${n}/${d} no se puede escribir sin tresillos`)
  return ticks
}

export function fromTicks(ticks: number): Fraction {
  return fraction(ticks, TICKS_PER_WHOLE)
}
