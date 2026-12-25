import { compare, subtract, ZERO, type Fraction } from './fraction'
import {
  beatUnitOf,
  NOTE_BASES,
  SCORE_SCHEMA_VERSION,
  timeSignatureDuration,
  writtenDurationOf,
  type Id,
  type KeySignature,
  type NoteValue,
  type ScoreDocument,
  type StaffMeasure,
  type TimeSignature,
  type Voice
} from './score'

/** De mayor a menor: redonda, blanca con puntillo, blanca, negra con puntillo… */
const REST_VALUES = NOTE_BASES.flatMap((base): NoteValue[] =>
  base === 1
    ? [{ base, dots: 0 }]
    : [
        { base, dots: 1 },
        { base, dots: 0 }
      ]
)

/**
 * Figuras que llenan justo un compás vacío. Solo para compases enteros, que se
 * dibujan con un silencio de compás sea cual sea su medida: cómo se parten los
 * silencios entre notas lo dicen las reglas de escritura (`notacion-mvp.md` §2.3).
 */
export function measureRestValues(length: Fraction): NoteValue[] {
  const values: NoteValue[] = []
  let rest = length
  for (const value of REST_VALUES) {
    const duration = writtenDurationOf(value)
    while (compare(rest, duration) >= 0) {
      values.push({ ...value })
      rest = subtract(rest, duration)
    }
  }
  if (compare(length, ZERO) <= 0 || rest.n !== 0) {
    throw new RangeError(`No hay silencios que llenen ${length.n}/${length.d}`)
  }
  return values
}

/** Voz con solo silencios que llena un compás. */
export function emptyVoice(length: Fraction, newId: () => Id): Voice {
  return {
    events: measureRestValues(length).map((value) => ({ kind: 'rest', id: newId(), value }))
  }
}

export interface EmptyScoreOptions {
  key: KeySignature
  time: TimeSignature
  /** Pulsos por minuto, como en la ficha: la unidad sale del compás (`beatUnitOf`). */
  bpm: number
  measureCount: number
  /** Genera los identificadores (en la app, `crypto.randomUUID`). */
  newId: () => Id
}

/** Partitura vacía: compases en silencio, una voz por mano. */
export function createEmptyScore({
  key,
  time,
  bpm,
  measureCount,
  newId
}: EmptyScoreOptions): ScoreDocument {
  if (!Number.isInteger(measureCount) || measureCount < 1) {
    throw new RangeError(`Número de compases no válido: ${measureCount}`)
  }
  const length = timeSignatureDuration(time)
  const staff = (): StaffMeasure => ({ voices: [emptyVoice(length, newId)] })
  return {
    schemaVersion: SCORE_SCHEMA_VERSION,
    measures: Array.from({ length: measureCount }, (_, index) => ({
      id: newId(),
      ...(index === 0 ? { key, time, tempo: { bpm, beatUnit: beatUnitOf(time) } } : {}),
      staves: [staff(), staff()]
    })),
    drafts: []
  }
}
