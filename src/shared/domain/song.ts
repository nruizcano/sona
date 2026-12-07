import * as z from 'zod'
import {
  KeySignatureInputSchema,
  KeyValueSchema,
  TempoInputSchema,
  TempoValueSchema,
  TimeSignatureInputSchema,
  TimeSignatureValueSchema
} from './songFacts'

/**
 * Canciones (ADR 0002 D1): esquemas del dominio `songs` del contrato IPC.
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */

/** Cover o composición propia. Igual que `SONG_KINDS` de `src/main/db/schema.ts` (lo comprueba un test). */
export const SONG_KINDS = ['cover', 'original'] as const
export type SongKind = (typeof SONG_KINDS)[number]

/** Longitud máxima del título y del artista. */
export const SONG_TEXT_MAX_LENGTH = 200

/** Caracteres de control (saltos de línea, tabuladores…): un título es una sola línea. */
const CONTROL_CHARACTERS = /\p{Cc}/u

/**
 * Título o artista: se recorta (`trim`), no puede quedar vacío, tiene como
 * mucho `SONG_TEXT_MAX_LENGTH` caracteres y no lleva caracteres de control.
 * `trim` no cambia el tipo (sigue siendo `string`): no es una transformación
 * en el sentido de la ADR 0008 D3.
 */
const SongTextInputSchema = z
  .string()
  .trim()
  .min(1)
  .max(SONG_TEXT_MAX_LENGTH)
  .refine((text) => !CONTROL_CHARACTERS.test(text), { message: 'Caracteres de control' })

/** Cover introducido a mano (H-022 CA1): basta con título y artista. */
export const CreateCoverInputSchema = z.strictObject({
  title: SongTextInputSchema,
  artist: SongTextInputSchema
})
export type CreateCoverInput = z.infer<typeof CreateCoverInputSchema>

/**
 * Composición propia (H-021 CA1): título, tonalidad, compás y tempo. Los
 * valores por defecto (do mayor, 4/4, 90 bpm) los pone la interfaz.
 */
export const CreateOriginalInputSchema = z.strictObject({
  title: SongTextInputSchema,
  key: KeySignatureInputSchema,
  timeSignature: TimeSignatureInputSchema,
  tempo: TempoInputSchema
})
export type CreateOriginalInput = z.infer<typeof CreateOriginalInputSchema>

/** Entrada de los canales que reciben solo el id de una canción. */
export const SongIdInputSchema = z.strictObject({ id: z.uuid() })
export type SongIdInput = z.infer<typeof SongIdInputSchema>

/**
 * Datos de la ficha mínima (SONA-24): cabecera y valores elegidos de tonalidad,
 * compás y tempo (`null` si no hay). La ficha completa, con la procedencia de
 * cada dato, llegará con SONA-35.
 */
export const SongSummarySchema = z.object({
  id: z.uuid(),
  kind: z.enum(SONG_KINDS),
  title: z.string().min(1),
  /** `null` en composiciones propias. */
  artist: z.string().min(1).nullable(),
  key: KeyValueSchema.nullable(),
  timeSignature: TimeSignatureValueSchema.nullable(),
  tempo: TempoValueSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime()
})
export type SongSummary = z.infer<typeof SongSummarySchema>

/**
 * Forma normalizada de un título o artista para buscar (H-011 CA2) y detectar
 * duplicados (H-020 CA3): minúsculas, sin tildes ni diacríticos (`ñ` → `n`) y
 * con los espacios repetidos reducidos a uno.
 */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}
