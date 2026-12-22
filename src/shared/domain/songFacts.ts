import * as z from 'zod'
import { MODES, SECTION_TYPES } from '../music/format/types'
import { PROGRESSION_MAX_LENGTH, parseProgression } from '../music/progression'

/**
 * Valores de los datos musicales de la ficha (ADR 0002, `song_field_values.value`;
 * formato de `docs/musica/ficha.md` §2 y `docs/musica/terminologia.md` §4).
 *
 * Tonalidad, compás y tempo (H-021), letra y contexto (SONA-35), acordes por
 * secciones (SONA-38). La estructura se añadirá con su historia (SONA-40).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * Cada valor tiene dos esquemas:
 * - `…Schema` (`z.object`): lo que se guarda y se devuelve por IPC. Es más
 *   permisivo (p. ej. admite modos como `dorian`), porque la ficha puede recibir
 *   datos de fuentes externas o de la IA.
 * - `…InputSchema` (`z.strictObject`): lo que introduce la autora. Más estricto.
 */

// --- Tonalidad ----------------------------------------------------------------

/** Tónica en ASCII, como en el modelo y en Tonal: letra mayúscula y alteración (`C`, `Eb`, `F#`, `Cbb`). */
export const TONIC_PATTERN = /^[A-G](?:##|#|bb|b)?$/

/** Modos de la armadura (ADR 0002 D2, `KeySignature`). Los únicos que se introducen al crear. */
export const KEY_SIGNATURE_MODES = ['major', 'minor'] as const
export type KeySignatureMode = (typeof KEY_SIGNATURE_MODES)[number]

/** Quintas de cada letra respecto a do (fa = −1, sol = +1…). */
const STEP_FIFTHS: Readonly<Record<string, number>> = {
  F: -1,
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5
}

/**
 * Número de alteraciones de la armadura (positivo = sostenidos, negativo =
 * bemoles) de una tonalidad mayor o menor. `null` si la tónica no es válida.
 * Ejemplos: `{Eb, major}` → −3; `{C#, minor}` → 4; `{G#, major}` → 8 (teórica).
 */
export function keyFifths(tonic: string, mode: KeySignatureMode): number | null {
  if (!TONIC_PATTERN.test(tonic)) return null
  const step = STEP_FIFTHS[tonic.charAt(0)]
  if (step === undefined) return null
  const accidental = tonic.slice(1)
  const alter = accidental.startsWith('#') ? accidental.length : -accidental.length
  return step + 7 * alter + (mode === 'minor' ? -3 : 0)
}

/** Máximo de alteraciones de una armadura real (do♯ mayor, do♭ mayor). */
export const MAX_KEY_FIFTHS = 7

/** Tonalidad de la ficha: tónica + modo (`{ tonic: 'Eb', mode: 'major' }`). */
export const KeyValueSchema = z.object({
  tonic: z.string().regex(TONIC_PATTERN),
  mode: z.enum(MODES)
})
export type KeyValue = z.infer<typeof KeyValueSchema>

/**
 * Tonalidad que introduce la autora: mayor o menor, con una armadura real (como
 * mucho 7 alteraciones). Rechaza tonalidades teóricas como sol♯ mayor (8 ♯).
 */
export const KeySignatureInputSchema = z
  .strictObject({
    tonic: z.string().regex(TONIC_PATTERN),
    mode: z.enum(KEY_SIGNATURE_MODES)
  })
  .refine(
    ({ tonic, mode }) => {
      const fifths = keyFifths(tonic, mode)
      return fifths !== null && Math.abs(fifths) <= MAX_KEY_FIFTHS
    },
    { message: 'Tonalidad sin armadura real (más de 7 alteraciones)', path: ['tonic'] }
  )
export type KeySignatureInput = z.infer<typeof KeySignatureInputSchema>

// --- Compás -------------------------------------------------------------------

/** Denominadores de compás admitidos (ADR 0002 D2, `TimeSignature.beatType`). */
export const BEAT_TYPES = [1, 2, 4, 8, 16] as const
export type BeatType = (typeof BEAT_TYPES)[number]

/** Numerador máximo de un compás (cubre 12/8, 15/8, 21/16…). */
export const MAX_TIME_BEATS = 32

const timeSignatureShape = {
  beats: z.int().min(1).max(MAX_TIME_BEATS),
  beatType: z.literal(BEAT_TYPES)
}

/** Compás de la ficha (`{ beats: 6, beatType: 8 }` = 6/8). */
export const TimeSignatureValueSchema = z.object(timeSignatureShape)
export type TimeSignatureValue = z.infer<typeof TimeSignatureValueSchema>

export const TimeSignatureInputSchema = z.strictObject(timeSignatureShape)

// --- Tempo --------------------------------------------------------------------

/** Rango de tempo admitido, en pulsos por minuto (el de un metrónomo amplio). */
export const MIN_TEMPO_BPM = 20
export const MAX_TEMPO_BPM = 400

const tempoShape = {
  /** Pulsos por minuto. La unidad de pulso se deduce del compás (negra; en compases compuestos, negra con puntillo). */
  bpm: z.number().min(MIN_TEMPO_BPM).max(MAX_TEMPO_BPM)
}

/** Tempo de la ficha (`{ bpm: 90 }`). */
export const TempoValueSchema = z.object(tempoShape)
export type TempoValue = z.infer<typeof TempoValueSchema>

export const TempoInputSchema = z.strictObject(tempoShape)

// --- Letra (H-034) --------------------------------------------------------------

/**
 * Letra de la canción (LRCLIB o pegada por la autora, SONA-37). **Solo para uso
 * personal**: no se exporta ni se comparte (H-034 CA2). Al menos uno de los dos
 * textos, salvo en instrumentales.
 */
export const LyricsValueSchema = z
  .object({
    /** Letra sin marcas de tiempo, o `null`. */
    plain: z.string().min(1).nullable(),
    /** Letra sincronizada en formato LRC (`[mm:ss.xx] línea`), o `null`. */
    synced: z.string().min(1).nullable(),
    /** La canción es instrumental (no tiene letra). */
    instrumental: z.boolean()
  })
  .refine((lyrics) => lyrics.instrumental || lyrics.plain !== null || lyrics.synced !== null, {
    message: 'Letra vacía'
  })
export type LyricsValue = z.infer<typeof LyricsValueSchema>

// --- Ámbito de la melodía (H-037) -------------------------------------------------

/** Notas admitidas en el ámbito: las del piano de 88 teclas (la0 – do8), en MIDI. */
export const MIN_RANGE_MIDI = 21
export const MAX_RANGE_MIDI = 108

const RangeMidiSchema = z.int().min(MIN_RANGE_MIDI).max(MAX_RANGE_MIDI)
const melodyRangeShape = {
  /** Nota más grave (MIDI). */
  lowest: RangeMidiSchema,
  /** Nota más aguda (MIDI). Igual que `lowest` si la melodía tiene una sola nota. */
  highest: RangeMidiSchema
}
const isOrderedRange = (range: { lowest: number; highest: number }): boolean =>
  range.lowest <= range.highest
const orderedRangeIssue = {
  message: 'La nota más grave está por encima de la más aguda',
  path: ['highest']
}

/**
 * Ámbito de la melodía vocal en la **tonalidad original** y en **sonido real**
 * (`docs/musica/ficha.md` §6.1). En MIDI, sin ortografía: el nombre de cada nota
 * lo decide la tonalidad en que se ve la ficha.
 */
export const MelodyRangeValueSchema = z
  .object(melodyRangeShape)
  .refine(isOrderedRange, orderedRangeIssue)
export type MelodyRangeValue = z.infer<typeof MelodyRangeValueSchema>

export const MelodyRangeInputSchema = z
  .strictObject(melodyRangeShape)
  .refine(isOrderedRange, orderedRangeIssue)
export type MelodyRangeInput = z.infer<typeof MelodyRangeInputSchema>

// --- Contexto (H-035) -----------------------------------------------------------

/**
 * Enlace a una fuente: solo `https` (lo que guardan las fuentes y lo único que
 * `main` abre en el navegador, `isSafeExternalUrl`). Así nunca llega a la
 * interfaz un `javascript:` o un `file:`.
 */
export const HttpsUrlSchema = z.url({ protocol: /^https$/ })

/**
 * Texto de contexto de la canción («De qué trata», «Cómo se compuso» y
 * «Curiosidades»; de Wikipedia, de la IA o de la autora). Las
 * fuentes enlazadas van en las citas del valor (`citations`), no aquí. Se
 * guarda en el idioma en que se obtuvo (`locale` del valor, ADR 0012 D9-D10).
 *
 * Los textos de la IA y de la autora llevan a `null` el título del artículo, la
 * descripción y la licencia. En «Curiosidades» de la IA hay una por línea.
 */
export const ContextTextValueSchema = z.object({
  text: z.string().min(1),
  /** Título del artículo de origen (Wikipedia), o `null`. */
  articleTitle: z.string().min(1).nullable(),
  /** Descripción corta («canción de Queen de 1975»), o `null`. */
  description: z.string().min(1).nullable(),
  /** Licencia del texto (Wikipedia: «CC BY-SA 4.0»), que se muestra junto a la fuente; o `null`. */
  license: z.string().min(1).nullable(),
  licenseUrl: HttpsUrlSchema.nullable()
})
export type ContextTextValue = z.infer<typeof ContextTextValueSchema>

// --- Acordes por secciones (H-033) ------------------------------------------------

/** Confianza de la IA en una sección o en un dato (`docs/musica/ficha.md` §4.3). */
export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number]

/** Número que se guarda en `confidence` de un valor para cada nivel. */
export const CONFIDENCE_VALUES: Readonly<Record<ConfidenceLevel, number>> = {
  high: 0.9,
  medium: 0.6,
  low: 0.3
}

/** Nivel de un `confidence` guardado (también si es la media de varias secciones). */
export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= 0.75) return 'high'
  return confidence >= 0.45 ? 'medium' : 'low'
}

/** Máximo de secciones de una canción (una suite larga ronda las 25). */
export const MAX_CHORD_SECTIONS = 60

/** Progresión con la gramática de `ficha.md` §3.2, con símbolos en ASCII americano. */
export const ProgressionTextSchema = z
  .string()
  .min(1)
  .max(PROGRESSION_MAX_LENGTH)
  .refine((text) => parseProgression(text).ok, { message: 'Progresión no válida' })

/**
 * Una sección con sus acordes. Sin etiqueta: la pone el formateador
 * (`sectionLabels`, ADR 0012 D9).
 */
export const ChordSectionSchema = z.object({
  type: z.enum(SECTION_TYPES),
  /** Aparición de ese tipo en la canción (1, 2…). La calcula `main` por el orden. */
  occurrence: z.int().min(1),
  /** Tonalidad de la sección, solo si difiere de la de la canción (modula); si no, `null`. */
  key: KeyValueSchema.nullable(),
  /** `null` si no se conocen los acordes de esta sección. */
  progression: ProgressionTextSchema.nullable(),
  /** Confianza de la IA, o `null` si lo ha escrito la autora. */
  confidence: z.enum(CONFIDENCE_LEVELS).nullable()
})
export type ChordSection = z.infer<typeof ChordSectionSchema>

/** Acordes de la canción, en el orden en que suenan las secciones. */
export const ChordsValueSchema = z.object({
  sections: z.array(ChordSectionSchema).min(1).max(MAX_CHORD_SECTIONS)
})
export type ChordsValue = z.infer<typeof ChordsValueSchema>

/**
 * Acordes que escribe la autora: reemplazan la lista entera. Sin `occurrence`
 * (la calcula `main`) ni `confidence`. La progresión va ya en ASCII americano:
 * la interfaz convierte lo tecleado con `parseProgressionInput`.
 */
export const ChordsInputSchema = z.strictObject({
  sections: z
    .array(
      z.strictObject({
        type: z.enum(SECTION_TYPES),
        key: KeySignatureInputSchema.nullable(),
        progression: ProgressionTextSchema.nullable()
      })
    )
    .min(1)
    .max(MAX_CHORD_SECTIONS)
})
export type ChordsInput = z.infer<typeof ChordsInputSchema>

/** Numera las secciones de cada tipo por su orden (`occurrence`). */
export function withOccurrences<S extends Pick<ChordSection, 'type'>>(
  sections: readonly S[]
): (S & Pick<ChordSection, 'occurrence'>)[] {
  const seen = new Map<ChordSection['type'], number>()
  return sections.map((section) => {
    const occurrence = (seen.get(section.type) ?? 0) + 1
    seen.set(section.type, occurrence)
    return { ...section, occurrence }
  })
}
