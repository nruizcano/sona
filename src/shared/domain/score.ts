import type { Alter, KeyValue, Step } from '../music/format/types'
import { fraction, multiply, sum, type Fraction } from './fraction'
import type { QuantizeParams } from './quantization'
import type { BeatType, KeySignatureMode } from './songFacts'

/**
 * El documento de partitura (ADR 0002 D2): qué es una partitura en Sona. Lo usan
 * el dibujo, la edición, la reproducción, la grabación y los formatos.
 *
 * Aquí están los tipos y las cuentas básicas. La forma se valida al guardar y
 * leer con `scoreSchema.ts`, y las reglas musicales, con `validateDocument.ts`.
 */

/** Identificador estable: la selección, los borradores y el redibujado dependen de él. */
export type Id = string

/** Figuras: redonda = 1, blanca = 2, negra = 4… semifusa = 64. */
export const NOTE_BASES = [1, 2, 4, 8, 16, 32, 64] as const
export type NoteBase = (typeof NOTE_BASES)[number]

/**
 * Grupo de valoración especial: `actual` figuras en el tiempo de `normal` (3:2 =
 * tresillo). `group` dice qué figuras van juntas: con la proporción sola, cuatro
 * figuras seguidas pueden ser un grupo o dos. El MVP los conserva al importar,
 * pero no los crea.
 */
export interface TupletRef {
  actual: number
  normal: number
  group: Id
}

/** Figura escrita. Su duración exacta sale de `durationOf`. */
export interface NoteValue {
  base: NoteBase
  dots: 0 | 1 | 2
  tuplet?: TupletRef
}

/** Nombre escrito de la nota. Octava científica: do4 = MIDI 60. */
export interface Spelling {
  step: Step
  alter: Alter
  octave: number
}

export const ACCIDENTAL_DISPLAYS = ['auto', 'force', 'cautionary', 'hide'] as const
export type AccidentalDisplay = (typeof ACCIDENTAL_DISPLAYS)[number]

export interface Note {
  id: Id
  /** 0–127 (21–108 en un piano). */
  midi: number
  spelling: Spelling
  /** La autora fijó el nombre a mano: no se recalcula (`ortografia.md`, regla 0). */
  spellingLocked?: boolean
  /** Ligada a la nota de igual altura del evento siguiente de su voz, aunque esté en otro compás. */
  tieToNext?: boolean
  /** 1–127, de la toma. */
  velocity?: number
  /** Por defecto, `auto`. */
  accidentalDisplay?: AccidentalDisplay
  /** Mensaje de la toma del que sale. */
  source?: { takeId: Id; index: number }
}

/** Una o varias notas a la vez. */
export interface ChordEvent {
  kind: 'chord'
  id: Id
  value: NoteValue
  notes: Note[]
  arpeggiated?: boolean
}

export interface RestEvent {
  kind: 'rest'
  id: Id
  value: NoteValue
  /** No se dibuja, pero ocupa su sitio. */
  hidden?: boolean
}

export type VoiceEvent = ChordEvent | RestEvent

/** Sus figuras llenan el compás exacto: los huecos son silencios escritos. */
export interface Voice {
  events: VoiceEvent[]
}

export const CLEFS = ['treble', 'bass'] as const
export type Clef = (typeof CLEFS)[number]

export interface StaffMeasure {
  /** Solo si cambia en este compás. */
  clef?: Clef
  /** La voz 1 (plicas arriba) y, solo donde se usa, la 2 (plicas abajo). */
  voices: [Voice] | [Voice, Voice]
}

/** Mano derecha y mano izquierda. */
export type StaffPair = [StaffMeasure, StaffMeasure]

export interface KeySignature extends KeyValue {
  mode: KeySignatureMode
}

export interface TimeSignature {
  beats: number
  beatType: BeatType
  /** Compases irregulares: 5/4 = [3, 2], 7/8 = [2, 2, 3]. */
  grouping?: number[]
}

export interface Tempo {
  bpm: number
  beatUnit: NoteValue
}

/** Tonalidad, compás y tempo están en el primer compás y donde cambian; el resto los hereda. */
export interface Measure {
  id: Id
  key?: KeySignature
  time?: TimeSignature
  tempo?: Tempo
  /** Anacrusa: lo que dura de verdad el primer compás. Solo en él. */
  pickup?: Fraction
  staves: StaffPair
}

/** Contenido de un compás, sin sus atributos. */
export type MeasureContent = Pick<Measure, 'staves'>

/** Propuesta pendiente de aceptar, sacada de una toma. */
export interface Draft {
  id: Id
  takeId: Id
  /** "Toma 3". */
  label: string
  /** Primer compás del rango. Si se borra, el borrador queda sin posición. */
  anchorMeasureId: Id
  measureCount: number
  content: MeasureContent[]
  quantization: QuantizeParams
  /** ISO 8601. */
  createdAt: string
}

/** Versión actual del documento guardado. Al cambiar su forma: +1 y una migración. */
export const SCORE_SCHEMA_VERSION = 1

export interface ScoreDocument {
  schemaVersion: typeof SCORE_SCHEMA_VERSION
  measures: Measure[]
  /** Solo los pendientes. */
  drafts: Draft[]
}

// --- Duraciones ----------------------------------------------------------------

/** Duración de la figura tal como se escribe, sin contar el grupo de valoración especial. */
export function writtenDurationOf({ base, dots }: Omit<NoteValue, 'tuplet'>): Fraction {
  // Cada puntillo añade la mitad de lo anterior: 1, 3/2 y 7/4.
  return fraction(2 ** (dots + 1) - 1, base * 2 ** dots)
}

/** Lo que dura la figura, en redondas. */
export function durationOf(value: NoteValue): Fraction {
  const written = writtenDurationOf(value)
  if (!value.tuplet) return written
  return multiply(written, fraction(value.tuplet.normal, value.tuplet.actual))
}

export function voiceDuration(voice: Voice): Fraction {
  return sum(voice.events.map((event) => durationOf(event.value)))
}

/** Lo que dura un compás completo: 6/8 = 3/4 de redonda. */
export function timeSignatureDuration({ beats, beatType }: TimeSignature): Fraction {
  return fraction(beats, beatType)
}

/**
 * Unidad de pulso del tempo según el compás (`docs/musica/README.md`, "Pulso";
 * `notacion-mvp.md`): la figura del denominador en los compases simples (negra
 * en 2/4, 3/4 y 4/4; blanca en 2/2) y, en los compuestos (numerador múltiplo de
 * 3 y mayor que 3: 6/8, 9/8, 12/8, 6/4), la figura del doble con puntillo
 * (negra con puntillo en 6/8).
 */
export function beatUnitOf({ beats, beatType }: TimeSignature): NoteValue {
  if (beats > 3 && beats % 3 === 0 && beatType > 1) {
    return { base: (beatType / 2) as NoteBase, dots: 1 }
  }
  return { base: beatType, dots: 0 }
}

// --- Contexto heredado -----------------------------------------------------------

/** Lo que rige en un compás, lo defina él o uno anterior. */
export interface MeasureContext {
  key: KeySignature
  time: TimeSignature
  tempo: Tempo
  /** Claves de la mano derecha y la izquierda. */
  clefs: [Clef, Clef]
  /** Lo que dura el compás: el del compás o, en la anacrusa, el suyo. */
  length: Fraction
}

/** Contexto de todos los compases, en una sola pasada. Lanza si el primero no define todo. */
export function measureContexts(measures: readonly Measure[]): MeasureContext[] {
  let key: KeySignature | undefined
  let time: TimeSignature | undefined
  let tempo: Tempo | undefined
  let clefs: [Clef, Clef] = ['treble', 'bass']
  return measures.map((measure, index) => {
    key = measure.key ?? key
    time = measure.time ?? time
    tempo = measure.tempo ?? tempo
    if (!key || !time || !tempo) {
      throw new Error('El primer compás no define la tonalidad, el compás y el tempo')
    }
    const [right, left] = measure.staves
    clefs = [right.clef ?? clefs[0], left.clef ?? clefs[1]]
    const pickup = index === 0 ? measure.pickup : undefined
    return { key, time, tempo, clefs, length: pickup ?? timeSignatureDuration(time) }
  })
}

/** Contexto de un compás. Para recorrerlos todos, `measureContexts`. */
export function resolveMeasureContext(
  doc: Pick<ScoreDocument, 'measures'>,
  index: number
): MeasureContext {
  const context = measureContexts(doc.measures.slice(0, index + 1))[index]
  if (!context) throw new RangeError(`No existe el compás ${index}`)
  return context
}
