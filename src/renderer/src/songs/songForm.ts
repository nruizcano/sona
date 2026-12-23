import {
  SONG_TEXT_MAX_LENGTH,
  SongYearSchema,
  type SearchRecordingsInput
} from '@shared/domain/song'
import { CONTEXT_TEXT_MAX_LENGTH } from '@shared/domain/songSheet'
import {
  BEAT_TYPES,
  MAX_TEMPO_BPM,
  MAX_TIME_BEATS,
  MIN_TEMPO_BPM,
  type BeatType
} from '@shared/domain/songFacts'
import type { KeyChoice } from './songFacts'

/**
 * Validación de los formularios de P2 (SONA-24) antes de enviar. Repite las
 * reglas que aplica `main` (`CreateCoverInputSchema`, `CreateOriginalInputSchema`)
 * con sus mismas constantes, para dar un error por campo en lugar del genérico
 * de `INVALID_INPUT`.
 */

/** Valores por defecto de una composición (H-021 CA1): do mayor, 4/4, 90 bpm. */
export const DEFAULT_ORIGINAL = {
  key: { tonic: 'C', mode: 'major' },
  beats: 4,
  beatType: 4,
  bpm: 90
} as const satisfies { key: KeyChoice; beats: number; beatType: BeatType; bpm: number }

/** Lo escrito en la búsqueda o en el cover a mano (se conserva al cambiar entre ellos). */
export interface CoverFields {
  title: string
  artist: string
}

export const EMPTY_COVER_FIELDS: CoverFields = { title: '', artist: '' }

/** Motivo por el que un título o un artista no es válido. */
export type SongTextError = 'required' | 'tooLong' | 'controlCharacters'

/** Caracteres de control (tabuladores, saltos de línea…), como en `main`. */
const CONTROL_CHARACTERS = /\p{Cc}/u

/** Valida un título o artista **ya recortado** (`trim`). `null` si es válido. */
export function validateSongText(text: string): SongTextError | null {
  if (text.length === 0) return 'required'
  if (text.length > SONG_TEXT_MAX_LENGTH) return 'tooLong'
  if (CONTROL_CHARACTERS.test(text)) return 'controlCharacters'
  return null
}

export interface CoverSearchCheck {
  titleError: SongTextError | null
  artistError: SongTextError | null
  /** Búsqueda para `songs:searchRecordings`; solo vale si no hay errores. */
  query: SearchRecordingsInput
}

/** Valida lo escrito para buscar un cover (Inicio y P2): el artista es opcional. */
export function checkCoverSearch(fields: CoverFields): CoverSearchCheck {
  const title = fields.title.trim()
  const artist = fields.artist.trim()
  return {
    titleError: validateSongText(title),
    artistError: artist === '' ? null : validateSongText(artist),
    // Sin artista se omite la clave: una cadena vacía no es válida en el contrato.
    query: artist === '' ? { title } : { title, artist }
  }
}

/** Entero escrito por la usuaria dentro de `[min, max]`, o `null`. Sin decimales ni signos. */
function parseIntegerInRange(text: string, min: number, max: number): number | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  return value >= min && value <= max ? value : null
}

/** Numerador del compás (1–`MAX_TIME_BEATS`), o `null` si no es válido. */
export function parseBeats(text: string): number | null {
  return parseIntegerInRange(text, 1, MAX_TIME_BEATS)
}

/** Tempo en BPM (`MIN_TEMPO_BPM`–`MAX_TEMPO_BPM`, entero), o `null` si no es válido. */
export function parseBpm(text: string): number | null {
  return parseIntegerInRange(text, MIN_TEMPO_BPM, MAX_TEMPO_BPM)
}

/** Denominador del compás elegido en el `<select>`, o `null`. */
export function parseBeatType(text: string): BeatType | null {
  return BEAT_TYPES.find((beatType) => String(beatType) === text) ?? null
}

// --- Corregir la ficha (P3, SONA-36) ----------------------------------------------

/** Motivo por el que un texto opcional (álbum) no es válido. Vacío es válido (sin álbum). */
export type OptionalSongTextError = Exclude<SongTextError, 'required'>

/** Valida un álbum **ya recortado**: vacío vale (`null` en la entrada). `null` si es válido. */
export function validateOptionalSongText(text: string): OptionalSongTextError | null {
  if (text.length === 0) return null
  const error = validateSongText(text)
  return error === 'required' ? null : error
}

/** Primer y último año admitidos (cuatro cifras, `SongYearSchema`). */
export const MIN_SONG_YEAR = 1000
export const MAX_SONG_YEAR = 9999

/**
 * Año escrito por la usuaria: `null` si está vacío (sin año), el número si es
 * válido o `undefined` si no lo es.
 */
export function parseYear(text: string): number | null | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (!/^\d{4}$/.test(trimmed)) return undefined
  const year = Number(trimmed)
  return SongYearSchema.safeParse(year).success ? year : undefined
}

/** Motivo por el que un texto de contexto no es válido. */
export type ContextTextError = 'required' | 'tooLong' | 'controlCharacters'

/** Caracteres de control salvo tabulador y saltos de línea (como `ContextTextInputSchema`). */
const CONTROL_CHARACTERS_EXCEPT_NEWLINES = /[^\P{Cc}\t\n\r]/u

/** Valida un texto de contexto **ya recortado** (`trim`). `null` si es válido. */
export function validateContextText(text: string): ContextTextError | null {
  if (text.length === 0) return 'required'
  if (text.length > CONTEXT_TEXT_MAX_LENGTH) return 'tooLong'
  if (CONTROL_CHARACTERS_EXCEPT_NEWLINES.test(text)) return 'controlCharacters'
  return null
}
