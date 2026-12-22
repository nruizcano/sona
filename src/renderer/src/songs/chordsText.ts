import {
  MAX_BLOCK_REPEATS,
  PROGRESSION_MAX_LENGTH,
  parseProgression,
  parseProgressionInput,
  stringifyProgression,
  type Progression,
  type ProgressionBar,
  type ProgressionErrorCode
} from '@shared/music'
import { NO_CHORD, parseChordInput, type MusicFormatter } from '@shared/music/format'

/**
 * Textos de una progresión (P3, SONA-38, H-033): cómo se ve, cómo se lee en
 * voz alta y cómo se edita. Código puro, sin React.
 */

/**
 * Progresión en trozos que no conviene partir: un compás en cada uno, con su
 * barra. Al pasar de línea, se corta entre compases.
 */
export function progressionChunks(progression: Progression, fmt: MusicFormatter): string[] {
  return stringifyProgression(progression, (symbol) => fmt.chord(symbol)).split(
    // Antes de un corchete o de la barra que abre un compás (no de la que cierra).
    / (?=\[)|(?<!\[) (?=\| [^\]|[])/
  )
}

/** Frases de la lectura en voz alta (`song.chords.spoken`). */
export interface SpokenProgressionTexts {
  bar: (bar: string, chords: string) => string
  repeat: (bar: string) => string
  block: (bars: string, times: number) => string
  blockEnd: string
  hold: string
  beats: (chord: string, count: number) => string
}

function spokenBar(
  bar: ProgressionBar,
  name: string,
  fmt: MusicFormatter,
  texts: SpokenProgressionTexts
): string {
  if (bar.kind === 'repeat') return texts.repeat(name)
  const chords: { text: string; beats: number }[] = []
  for (const cell of bar.cells) {
    const last = chords.at(-1)
    if (cell.kind !== 'hold') {
      const symbol = cell.kind === 'noChord' ? NO_CHORD : cell.symbol
      chords.push({ text: fmt.chord(symbol, 'long'), beats: 1 })
    } else if (last) last.beats += 1
    else chords.push({ text: texts.hold, beats: 1 })
  }
  // Los pulsos solo se dicen si el reparto no es a partes iguales.
  const uneven = chords.some(({ beats }) => beats !== chords[0]?.beats)
  return texts.bar(
    name,
    chords.map(({ text, beats }) => (uneven ? texts.beats(text, beats) : text)).join('; ')
  )
}

/**
 * Progresión para lectores de pantalla, compás a compás, con los acordes en su
 * forma larga ("compás 1: do mayor."). Los compases se cuentan desde el
 * principio de la sección; un bloque repetido cuenta todas sus vueltas.
 */
export function spokenProgression(
  progression: Progression,
  fmt: MusicFormatter,
  texts: SpokenProgressionTexts
): string {
  let next = 1
  return progression.blocks
    .flatMap(({ bars, times }) => {
      const first = next
      next += bars.length * times
      const spoken = bars.map((bar, index) => spokenBar(bar, fmt.bar(first + index), fmt, texts))
      return times === 1
        ? spoken
        : [
            texts.block(fmt.barRange(first, first + bars.length - 1), times),
            ...spoken,
            texts.blockEnd
          ]
    })
    .join(' ')
}

/**
 * Progresión guardada → texto para editarla, con signos que se teclean (`Bb`,
 * `F#m7`). Con el cifrado latino, "Lam"; si un acorde no se pudiera volver a
 * leer igual, se deja como está guardado.
 */
export function editableProgression(stored: string, fmt: MusicFormatter): string {
  const { options } = fmt
  const result = parseProgression(stored)
  if (!result.ok || options.locale !== 'es' || options.chordNaming !== 'latin') return stored
  return stringifyProgression(result.progression, (symbol) => {
    const latin = fmt.chord(symbol).replaceAll('♯', '#').replaceAll('♭', 'b')
    return parseChordInput(latin, options) === symbol ? latin : symbol
  })
}

export type ProgressionFieldError = { code: ProgressionErrorCode; token: string; max: number }
export type ProgressionField =
  { ok: true; progression: string | null } | { ok: false; error: ProgressionFieldError }

/** Lo tecleado en una sección → progresión que se guarda (`null` si está vacío) o su error. */
export function readProgressionField(text: string, fmt: MusicFormatter): ProgressionField {
  if (text.trim() === '') return { ok: true, progression: null }
  const fail = (code: ProgressionErrorCode, token: string | null): ProgressionField => ({
    ok: false,
    error: {
      code,
      token: token ?? '',
      max: code === 'tooLong' ? PROGRESSION_MAX_LENGTH : MAX_BLOCK_REPEATS
    }
  })
  const result = parseProgressionInput(text, fmt.options)
  if (!result.ok) return fail(result.error.code, result.error.token)
  const progression = stringifyProgression(result.progression)
  // Al guardarla se añaden espacios y barras: también tiene que caber así.
  return progression.length > PROGRESSION_MAX_LENGTH
    ? fail('tooLong', null)
    : { ok: true, progression }
}
