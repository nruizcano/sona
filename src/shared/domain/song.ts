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
export const SongTextInputSchema = z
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

// --- Buscar la canción en MusicBrainz (H-020, SONA-28) --------------------------

/**
 * MBID de una grabación de MusicBrainz: UUID en minúsculas. No se usa `z.uuid()`
 * porque exige versión y variante RFC 9562, y un MBID solo garantiza la forma.
 */
export const MBID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const MbidSchema = z.string().regex(MBID_PATTERN)

/** Año de publicación (cuatro cifras). */
export const SongYearSchema = z.int().min(1000).max(9999)

/** Duración máxima admitida de una grabación: 24 h. */
export const SONG_MAX_DURATION_MS = 24 * 60 * 60 * 1000
export const SongDurationMsSchema = z.int().min(0).max(SONG_MAX_DURATION_MS)

/**
 * Búsqueda de grabaciones (H-020 CA1): título y, opcionalmente, artista. Mismos
 * límites que al crear un cover. Si no hay artista, se omite la clave (una
 * cadena vacía o solo con espacios no es válida).
 */
export const SearchRecordingsInputSchema = z.strictObject({
  title: SongTextInputSchema,
  artist: SongTextInputSchema.optional()
})
export type SearchRecordingsInput = z.infer<typeof SearchRecordingsInputSchema>

/**
 * Una grabación encontrada en MusicBrainz. Los textos ya cumplen los límites de
 * `createCoverFromRecording`: `main` descarta las grabaciones cuyo título o
 * artista no los cumplen y deja a `null` el álbum, el año o la duración que no
 * los cumplan.
 */
export const RecordingSearchResultSchema = z.object({
  mbid: MbidSchema,
  title: z.string().min(1),
  artist: z.string().min(1),
  /** Álbum más representativo (oficial y de estudio si lo hay), o `null`. */
  album: z.string().min(1).nullable(),
  /** Año de la primera publicación, o `null`. */
  year: SongYearSchema.nullable(),
  durationMs: SongDurationMsSchema.nullable(),
  /** Aclaración de MusicBrainz («live», «acoustic»…) para distinguir versiones, o `null`. */
  disambiguation: z.string().min(1).nullable(),
  /** Id de la canción de la librería con este MBID (H-020 CA3), o `null` si no está. */
  existingSongId: z.uuid().nullable()
})
export type RecordingSearchResult = z.infer<typeof RecordingSearchResultSchema>

/** Salida de `songs:searchRecordings`, por relevancia. Objeto para poder ampliarlo. */
export const RecordingSearchResultsSchema = z.object({
  recordings: z.array(RecordingSearchResultSchema)
})
export type RecordingSearchResults = z.infer<typeof RecordingSearchResultsSchema>

/**
 * Cover a partir de la grabación elegida (H-020 CA2): su MBID y sus datos, tal
 * como llegaron en `songs:searchRecordings` (sin `disambiguation` ni
 * `existingSongId`).
 */
export const CreateCoverFromRecordingInputSchema = z.strictObject({
  mbid: MbidSchema,
  title: SongTextInputSchema,
  artist: SongTextInputSchema,
  album: SongTextInputSchema.nullable(),
  year: SongYearSchema.nullable(),
  durationMs: SongDurationMsSchema.nullable()
})
export type CreateCoverFromRecordingInput = z.infer<typeof CreateCoverFromRecordingInputSchema>

/**
 * Corregir la cabecera de la ficha (SONA-36, H-032 CA1): título, artista, álbum
 * y año, todos a la vez (lo que no se quiera cambiar se envía como está). Mismos
 * límites que al crear. `artist` es obligatorio en un cover y `null` en una
 * composición: si no, `main` responde `INVALID_INPUT` con la ruta `artist`. La
 * duración y el MBID no se editan.
 */
export const UpdateSongHeaderInputSchema = z.strictObject({
  id: z.uuid(),
  title: SongTextInputSchema,
  artist: SongTextInputSchema.nullable(),
  album: SongTextInputSchema.nullable(),
  year: SongYearSchema.nullable()
})
export type UpdateSongHeaderInput = z.infer<typeof UpdateSongHeaderInputSchema>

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
