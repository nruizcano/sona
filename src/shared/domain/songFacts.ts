import * as z from 'zod'
import { MODES } from '../music/format/types'

/**
 * Valores de los datos musicales de la ficha (ADR 0002, `song_field_values.value`;
 * formato de `docs/musica/ficha.md` §2 y `docs/musica/terminologia.md` §4).
 *
 * Tonalidad, compás y tempo (H-021), letra y contexto (SONA-35). Acordes y
 * estructura se añadirán con sus historias (SONA-38).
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

// --- Contexto (H-035) -----------------------------------------------------------

/**
 * Enlace a una fuente: solo `https` (lo que guardan las fuentes y lo único que
 * `main` abre en el navegador, `isSafeExternalUrl`). Así nunca llega a la
 * interfaz un `javascript:` o un `file:`.
 */
export const HttpsUrlSchema = z.url({ protocol: /^https$/ })

/**
 * Texto de contexto de la canción («De qué trata»; Wikipedia en SONA-34). Las
 * fuentes enlazadas van en las citas del valor (`citations`), no aquí. Se
 * guarda en el idioma en que se obtuvo (`locale` del valor, ADR 0012 D9-D10).
 *
 * Los textos de la IA (SONA-40) podrán dejar a `null` el título del artículo,
 * la descripción y la licencia.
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
