import * as z from 'zod'
import { STEPS } from '../music/format/types'
import type { Fraction } from './fraction'
import { QUANTIZE_GRIDS, type QuantizeParams } from './quantization'
import {
  ACCIDENTAL_DISPLAYS,
  CLEFS,
  NOTE_BASES,
  SCORE_SCHEMA_VERSION,
  type Draft,
  type KeySignature,
  type Measure,
  type Note,
  type NoteValue,
  type ScoreDocument,
  type StaffPair,
  type Tempo,
  type TimeSignature,
  type Voice
} from './score'
import {
  BEAT_TYPES,
  KeySignatureInputSchema,
  MAX_TEMPO_BPM,
  MAX_TIME_BEATS,
  MIN_TEMPO_BPM
} from './songFacts'

/**
 * Forma del documento de partitura al guardarlo y leerlo (ADR 0002 D2 y D5).
 *
 * Todo es `strictObject`: un campo desconocido es un error. Si se quitara sin
 * avisar, al volver a guardar se perdería.
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */

const IdSchema = z.string().min(1)

const FractionSchema: z.ZodType<Fraction> = z.strictObject({ n: z.int(), d: z.int().min(1) })

export const NoteValueSchema: z.ZodType<NoteValue> = z.strictObject({
  base: z.literal(NOTE_BASES),
  dots: z.literal([0, 1, 2]),
  tuplet: z
    .strictObject({ actual: z.int().min(2), normal: z.int().min(1), group: IdSchema })
    .optional()
})

const NoteSchema: z.ZodType<Note> = z.strictObject({
  id: IdSchema,
  midi: z.int().min(0).max(127),
  spelling: z.strictObject({
    step: z.enum(STEPS),
    alter: z.literal([-2, -1, 0, 1, 2]),
    octave: z.int().min(-2).max(10)
  }),
  spellingLocked: z.boolean().optional(),
  tieToNext: z.boolean().optional(),
  velocity: z.int().min(1).max(127).optional(),
  accidentalDisplay: z.enum(ACCIDENTAL_DISPLAYS).optional(),
  source: z.strictObject({ takeId: IdSchema, index: z.int().min(0) }).optional()
})

const VoiceSchema: z.ZodType<Voice> = z.strictObject({
  events: z
    .array(
      z.discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('chord'),
          id: IdSchema,
          value: NoteValueSchema,
          notes: z.array(NoteSchema).min(1),
          arpeggiated: z.boolean().optional()
        }),
        z.strictObject({
          kind: z.literal('rest'),
          id: IdSchema,
          value: NoteValueSchema,
          hidden: z.boolean().optional()
        })
      ])
    )
    .min(1)
})

const StaffMeasureSchema = z.strictObject({
  clef: z.enum(CLEFS).optional(),
  voices: z.union([z.tuple([VoiceSchema]), z.tuple([VoiceSchema, VoiceSchema])])
})
const StaffPairSchema: z.ZodType<StaffPair> = z.tuple([StaffMeasureSchema, StaffMeasureSchema])

const KeySchema: z.ZodType<KeySignature> = KeySignatureInputSchema

const TimeSchema: z.ZodType<TimeSignature> = z.strictObject({
  beats: z.int().min(1).max(MAX_TIME_BEATS),
  beatType: z.literal(BEAT_TYPES),
  grouping: z.array(z.int().min(1)).min(1).optional()
})

const BpmSchema = z.number().min(MIN_TEMPO_BPM).max(MAX_TEMPO_BPM)

const TempoSchema: z.ZodType<Tempo> = z.strictObject({
  bpm: BpmSchema,
  beatUnit: NoteValueSchema
})

const MeasureSchema: z.ZodType<Measure> = z.strictObject({
  id: IdSchema,
  key: KeySchema.optional(),
  time: TimeSchema.optional(),
  tempo: TempoSchema.optional(),
  pickup: FractionSchema.optional(),
  staves: StaffPairSchema
})

export const QuantizeParamsSchema: z.ZodType<QuantizeParams> = z.strictObject({
  tempo: BpmSchema,
  timeSignature: TimeSchema,
  firstDownbeatMs: z.number(),
  targetMeasureId: IdSchema,
  grid: z.enum(QUANTIZE_GRIDS),
  followTempo: z.boolean(),
  secondAnchor: z.strictObject({ atMs: z.number(), measureOffset: z.int().min(1) }).optional(),
  swing: z.boolean(),
  keepGraceNotes: z.boolean(),
  latencyCompensationMs: z.number(),
  filterGrazes: z.boolean()
})

const DraftSchema: z.ZodType<Draft> = z.strictObject({
  id: IdSchema,
  takeId: IdSchema,
  label: z.string().min(1),
  anchorMeasureId: IdSchema,
  measureCount: z.int().min(1),
  content: z.array(z.strictObject({ staves: StaffPairSchema })),
  quantization: QuantizeParamsSchema,
  createdAt: z.iso.datetime()
})

export const ScoreDocumentSchema: z.ZodType<ScoreDocument> = z.strictObject({
  schemaVersion: z.literal(SCORE_SCHEMA_VERSION),
  measures: z.array(MeasureSchema).min(1),
  drafts: z.array(DraftSchema)
})

export type ParseScoreResult =
  | { ok: true; document: ScoreDocument }
  /** Lo guardó una versión más nueva de Sona: no se toca. */
  | { ok: false; reason: 'newer-version'; version: number }
  | { ok: false; reason: 'invalid'; message: string }

const VersionSchema = z.looseObject({ schemaVersion: z.int().min(1) })

/**
 * Lee un documento guardado. Cuando haya una versión 2, aquí se actualizan los
 * antiguos, paso a paso, antes de comprobar su forma. Las reglas musicales se
 * comprueban aparte, con `validateDocument`.
 */
export function parseScoreDocument(data: unknown): ParseScoreResult {
  const version = VersionSchema.safeParse(data)
  if (!version.success) {
    return { ok: false, reason: 'invalid', message: z.prettifyError(version.error) }
  }
  const { schemaVersion } = version.data
  if (schemaVersion > SCORE_SCHEMA_VERSION) {
    return { ok: false, reason: 'newer-version', version: schemaVersion }
  }
  const parsed = ScoreDocumentSchema.safeParse(data)
  return parsed.success
    ? { ok: true, document: parsed.data }
    : { ok: false, reason: 'invalid', message: z.prettifyError(parsed.error) }
}
