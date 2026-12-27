import { add, ZERO } from '@shared/domain/fraction'
import { durationOf, type Id, type StaffPair } from '@shared/domain/score'
import type { SystemGeometry } from './hitTest'

/** El reloj no es exacto: una nota que cae justo ahora ya cuenta. */
const EPSILON = 1e-4
/** La línea va un poco a la izquierda de la nota, para no taparla. */
const GAP = 5

/** Cuándo empieza cada evento de un compás, en redondas. */
export function eventOnsets(staves: StaffPair): ReadonlyMap<Id, number> {
  const onsets = new Map<Id, number>()
  for (const { voices } of staves) {
    for (const voice of voices) {
      let position = ZERO
      for (const { id, value } of voice?.events ?? []) {
        onsets.set(id, position.n / position.d)
        position = add(position, durationOf(value))
      }
    }
  }
  return onsets
}

/**
 * Dónde va la línea de la reproducción: en la última nota que ha empezado, y salta
 * de una a otra. No se desliza: así dice qué se toca y no cansa la vista.
 * `null` si el compás no está dibujado.
 */
export function playheadX(
  { notes, measures }: Pick<SystemGeometry, 'notes' | 'measures'>,
  onsets: ReadonlyMap<Id, number>,
  measureId: Id,
  offset: number
): number | null {
  const measure = measures.find((box) => box.measureId === measureId)
  if (!measure) return null
  let latest = -1
  let x = measure.startX
  for (const note of notes) {
    const onset = onsets.get(note.eventId)
    if (note.measureId !== measureId || onset === undefined || onset > offset + EPSILON) continue
    if (onset > latest) {
      latest = onset
      x = note.x
    } else if (onset === latest) {
      x = Math.min(x, note.x)
    }
  }
  return x - GAP
}
