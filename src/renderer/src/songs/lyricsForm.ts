import { LYRICS_TEXT_MAX_LENGTH } from '@shared/domain/songSheet'

/**
 * Validación de la letra que pega la autora (P3, SONA-37, H-034 CA1). Sigue
 * a `LyricsInputSchema`: `main` normaliza los saltos de línea (CRLF y CR
 * sueltos a LF) y los tabuladores (a espacios), recorta y valida. Aquí se
 * mide igual, pero se envía el texto **tal cual**: la normalización es de
 * `main`.
 */

/** A partir de aquí se avisa de cuántos caracteres quedan (90 % del máximo). */
export const LYRICS_WARNING_LENGTH = Math.floor(LYRICS_TEXT_MAX_LENGTH * 0.9)

/**
 * Caracteres de control que `main` rechaza: todos salvo los saltos de línea y
 * el tabulador, que normaliza él.
 */
const LYRICS_CONTROL_CHARACTERS = /[^\P{Cc}\t\n\r]/u

export type LyricsTextError = 'required' | 'tooLong' | 'controlCharacters'

/** Longitud de la letra tal como la guardará `main` (saltos normalizados y recortada). */
export function lyricsLength(text: string): number {
  return text.replace(/\r\n?/g, '\n').trim().length
}

/** Valida la letra tal como se pega. `null` si `main` la aceptará. */
export function validateLyricsText(text: string): LyricsTextError | null {
  const length = lyricsLength(text)
  if (length === 0) return 'required'
  if (length > LYRICS_TEXT_MAX_LENGTH) return 'tooLong'
  if (LYRICS_CONTROL_CHARACTERS.test(text)) return 'controlCharacters'
  return null
}
