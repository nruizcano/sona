import { measureRestValues } from '../domain/createScore'
import type { Fraction } from '../domain/fraction'
import { NOTE_BASES, type NoteValue, type TimeSignature } from '../domain/score'
import { fromTicks, meterOf, TICKS_PER_WHOLE, toTicks, type Meter } from './meter'

/** Partir duraciones en figuras (`docs/musica/notacion-mvp.md` §2). */

export type NotatedKind = 'note' | 'rest'

/** Figura de 0 o 1 puntillo que dura justo eso, o `null`. */
function valueOfTicks(ticks: number): NoteValue | null {
  for (const base of NOTE_BASES) {
    const plain = TICKS_PER_WHOLE / base
    if (ticks === plain) return { base, dots: 0 }
    if (ticks === plain * 1.5) return { base, dots: 1 }
  }
  return null
}

/** Hay un múltiplo de `step` entre los dos extremos, sin contarlos. */
function crosses(start: number, end: number, step: number): boolean {
  return Math.floor(start / step) * step + step < end
}

function insideOneGroup(start: number, end: number, { groups }: Meter): boolean {
  return !groups.some((limit) => limit > start && limit < end)
}

/** Reglas de las notas (§2.2). La figura ya se sabe que existe. */
function noteFits(start: number, end: number, meter: Meter): boolean {
  const { unit, groups, length } = meter
  const duration = end - start
  if (!insideOneGroup(start, end, meter)) {
    if (groups.includes(start) && groups.includes(end)) return true
    // Compases de cuatro tiempos: blanca con puntillo en el 1 y blanca en el 2 (síncopa).
    const four = !meter.compound && length === 4 * unit
    return four && ((start === 0 && end === 3 * unit) || (start === unit && end === 3 * unit))
  }
  if (start % unit === 0) return true
  // A contratiempo solo cruza un pulso en la síncopa corchea–negra–corchea.
  if (crosses(start, end, unit)) return duration === unit && start % (unit / 2) === 0
  // Dentro del pulso, lo mismo con las posiciones más finas que su cuarta parte.
  const quarter = unit / 4
  return start % quarter === 0 || !crosses(start, end, quarter) || duration === quarter
}

/** Reglas de los silencios (§2.3): no se sincopan y se parten en cada pulso. */
function restFits(start: number, end: number, meter: Meter): boolean {
  const { unit, groups, length, compound } = meter
  const duration = end - start
  const startGroup = groups.indexOf(start)
  if (startGroup !== -1 && groups[startGroup + 1] === end) {
    // Grupo entero: media parte de un 4/4, un pulso de 6/8 o un grupo de 7/8.
    const four = !compound && length === 4 * unit
    if (four || compound || unit <= TICKS_PER_WHOLE / 8) return true
  }
  const dotted = valueOfTicks(duration)?.dots === 1
  return !dotted && duration <= unit && start % duration === 0
}

/** Por dónde partir: el límite métrico más fuerte que quede dentro. */
function cutPoint(start: number, end: number, { groups, length, unit, compound }: Meter): number {
  const inside = (points: number[]): number[] => points.filter((p) => p > start && p < end)
  const pick = (points: number[], onLevel: boolean): number | undefined =>
    onLevel ? points[points.length - 1] : points[0]

  // La mitad de un 12/8 pesa más que sus otros pulsos.
  if (compound && groups.length === 5 && inside([length / 2]).length) return length / 2
  const group = pick(inside(groups), groups.includes(start))
  if (group !== undefined) return group
  for (let step = unit; step >= 1; step /= 2) {
    const points: number[] = []
    for (let p = Math.floor(start / step) * step + step; p < end; p += step) points.push(p)
    const point = pick(points, start % step === 0)
    if (point !== undefined) return point
  }
  throw new RangeError('La duración es más corta que la figura más pequeña')
}

function split(start: number, end: number, meter: Meter, kind: NotatedKind): NoteValue[] {
  const value = valueOfTicks(end - start)
  const fits = kind === 'note' ? noteFits : restFits
  if (value && fits(start, end, meter)) return [value]
  const cut = cutPoint(start, end, meter)
  return [...split(start, cut, meter, kind), ...split(cut, end, meter, kind)]
}

/**
 * Figuras que escriben una duración que empieza en `position`, contada desde el
 * principio del compás. En las notas, van ligadas entre sí. Si pasa de la barra,
 * se parte en ella y sigue en otro compás igual.
 *
 * En una anacrusa, `position` cuenta desde donde empezaría el compás completo: un
 * compás de anacrusa de una corchea en 4/4 empieza en 7/8.
 */
export function toNotatedDurations(
  position: Fraction,
  duration: Fraction,
  time: TimeSignature,
  kind: NotatedKind
): NoteValue[] {
  const meter = meterOf(time)
  let start = toTicks(position)
  let left = toTicks(duration)
  if (start < 0 || left <= 0) throw new RangeError('La posición o la duración no son válidas')
  start %= meter.length
  const values: NoteValue[] = []
  while (left > 0) {
    const end = Math.min(start + left, meter.length)
    const wholeMeasure = start === 0 && end === meter.length
    values.push(
      ...(kind === 'rest' && wholeMeasure
        ? measureRestValues(fromTicks(meter.length))
        : split(start, end, meter, kind))
    )
    left -= end - start
    start = 0
  }
  return values
}
