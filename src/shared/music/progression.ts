import { isValidChordSymbol, NO_CHORD } from './format/chord'
import { parseChordInput } from './format/parse'
import type { MusicFormatOptions } from './format/types'

/**
 * Gramática de la progresión de acordes (`docs/musica/ficha.md` §3.2). Código
 * puro: lo usan la validación de los datos (`songFacts.ts`), la de la IA y la
 * interfaz (pintar y editar).
 *
 * - `|` separa compases (el primero y el último se pueden omitir; `||` = `|`).
 * - Dentro de un compás, símbolos separados por espacios. Cada símbolo o `.`
 *   ocupa un pulso; sin ningún `.`, los símbolos se reparten a partes iguales.
 * - `%` = repetir el compás anterior (solo en su compás). `N.C.` = sin acorde.
 * - `[ | C | G | ] x2` = repetir un bloque (sin anidar).
 *
 * No se comprueba que los pulsos cuadren con el compás de la canción: aquí no
 * se conoce (y en 6/8 se escriben tanto 2 como 6 pulsos).
 */

/** Longitud máxima de una progresión (una sección larga ronda los 500 caracteres). */
export const PROGRESSION_MAX_LENGTH = 2_000
/** Repeticiones admitidas de un bloque (`x2`…). */
export const MAX_BLOCK_REPEATS = 32

/** Un pulso (o un reparto igual) de un compás. */
export type ProgressionCell =
  /** Símbolo ASCII del modelo (`F#m7`, `Bb/D`). */
  | { kind: 'chord'; symbol: string }
  /** `N.C.` */
  | { kind: 'noChord' }
  /** `.`: sigue el acorde anterior. */
  | { kind: 'hold' }

export type ProgressionBar =
  | { kind: 'cells'; cells: ProgressionCell[] }
  /** `%`: igual que el compás anterior. */
  | { kind: 'repeat' }

/** Compases seguidos. `times` > 1 si van entre corchetes (`[ … ] x2`). */
export interface ProgressionBlock {
  bars: ProgressionBar[]
  times: number
}

export interface Progression {
  blocks: ProgressionBlock[]
}

export const PROGRESSION_ERROR_CODES = [
  /** No hay ningún compás. */
  'empty',
  'tooLong',
  /** `token` no es un acorde que Tonal sepa analizar. */
  'invalidChord',
  /** Un compás sin nada entre sus barras. */
  'emptyBar',
  /** `.` al principio, sin un acorde anterior que mantener. */
  'misplacedHold',
  /** `%` sin compás anterior o con más cosas en su compás. */
  'misplacedRepeat',
  /** Corchete sin pareja, anidado o vacío. */
  'invalidBlock',
  /** Falta `xN` tras `]` o N no está entre 2 y `MAX_BLOCK_REPEATS`. */
  'invalidRepeatCount'
] as const
export type ProgressionErrorCode = (typeof PROGRESSION_ERROR_CODES)[number]

export interface ProgressionError {
  code: ProgressionErrorCode
  /** Lo que ha fallado, tal como se escribió (para señalarlo), o `null`. */
  token: string | null
}

export type ProgressionResult =
  { ok: true; progression: Progression } | { ok: false; error: ProgressionError }

/** Lee un símbolo escrito y devuelve el del modelo, o `null` si no es un acorde. */
type ChordReader = (token: string) => string | null

class ProgressionSyntaxError extends Error {
  constructor(
    readonly code: ProgressionErrorCode,
    readonly token: string | null = null
  ) {
    super(code)
  }
}

function readBar(text: string, readChord: ChordReader, hasPrevious: boolean): ProgressionBar {
  const tokens = text.split(/\s+/).filter((token) => token !== '')
  if (tokens.length === 0) throw new ProgressionSyntaxError('emptyBar')
  if (tokens.includes('%')) {
    if (tokens.length > 1 || !hasPrevious) throw new ProgressionSyntaxError('misplacedRepeat', '%')
    return { kind: 'repeat' }
  }
  if (tokens[0] === '.' && !hasPrevious) throw new ProgressionSyntaxError('misplacedHold', '.')
  const cells = tokens.map((token): ProgressionCell => {
    if (token === '.') return { kind: 'hold' }
    const symbol = readChord(token)
    if (symbol === null) throw new ProgressionSyntaxError('invalidChord', token)
    return symbol === NO_CHORD ? { kind: 'noChord' } : { kind: 'chord', symbol }
  })
  return { kind: 'cells', cells }
}

/** Compases de un tramo sin corchetes. */
function readBars(text: string, readChord: ChordReader, hasPrevious: boolean): ProgressionBar[] {
  const inner = text
    .trim()
    .replace(/\|{2,}/g, '|')
    .replace(/^\|/, '')
    .replace(/\|$/, '')
  if (inner.trim() === '') return []
  const bars: ProgressionBar[] = []
  for (const bar of inner.split('|')) {
    bars.push(readBar(bar, readChord, hasPrevious || bars.length > 0))
  }
  return bars
}

function read(text: string, readChord: ChordReader): Progression {
  if (text.length > PROGRESSION_MAX_LENGTH) throw new ProgressionSyntaxError('tooLong')
  const blocks: ProgressionBlock[] = []
  let rest = text
  while (rest.trim() !== '') {
    const open = rest.indexOf('[')
    const plain = open === -1 ? rest : rest.slice(0, open)
    if (plain.includes(']')) throw new ProgressionSyntaxError('invalidBlock', ']')
    const bars = readBars(plain, readChord, blocks.length > 0)
    if (bars.length > 0) blocks.push({ bars, times: 1 })
    if (open === -1) break

    const close = rest.indexOf(']', open)
    const body = rest.slice(open + 1, close === -1 ? undefined : close)
    if (close === -1 || body.includes('[')) throw new ProgressionSyntaxError('invalidBlock', '[')
    const repeated = readBars(body, readChord, blocks.length > 0)
    if (repeated.length === 0) throw new ProgressionSyntaxError('invalidBlock', '[')
    const count = /^\s*[x×](\d+)(?=\s|\||\[|$)/i.exec(rest.slice(close + 1))
    const times = Number(count?.[1])
    if (!count || times < 2 || times > MAX_BLOCK_REPEATS) {
      throw new ProgressionSyntaxError('invalidRepeatCount', count?.[0].trim() ?? null)
    }
    blocks.push({ bars: repeated, times })
    rest = rest.slice(close + 1 + count[0].length)
  }
  if (blocks.length === 0) throw new ProgressionSyntaxError('empty')
  return { blocks }
}

function toResult(text: string, readChord: ChordReader): ProgressionResult {
  try {
    return { ok: true, progression: read(text, readChord) }
  } catch (error) {
    if (!(error instanceof ProgressionSyntaxError)) throw error
    return { ok: false, error: { code: error.code, token: error.token } }
  }
}

/** Analiza una progresión guardada (símbolos en ASCII del modelo). */
export function parseProgression(text: string): ProgressionResult {
  return toResult(text, (token) => (isValidChordSymbol(token) ? token : null))
}

/**
 * Analiza una progresión tecleada: además de los símbolos del modelo, admite lo
 * mismo que `parseChordInput` (♯ y ♭; en español, también "Lam" o "Si♭/Re").
 * Para guardarla: `stringifyProgression(result.progression)`.
 */
export function parseProgressionInput(
  text: string,
  options: MusicFormatOptions
): ProgressionResult {
  return toResult(
    text,
    (token) =>
      // `C6/9` no pasa por `parseChordInput` (lee `/9` como un bajo).
      parseChordInput(token, options) ?? (isValidChordSymbol(token) ? token : null)
  )
}

/**
 * Progresión → texto de la gramática. `formatChord` cambia cómo se escribe cada
 * acorde: por defecto, el símbolo del modelo (lo que se guarda); la interfaz
 * pasa el formateador (`fmt.chord`) o los grados (`chordDegree`).
 */
export function stringifyProgression(
  progression: Progression,
  formatChord: (symbol: string) => string = (symbol) => symbol
): string {
  const cellText = (cell: ProgressionCell): string =>
    cell.kind === 'chord' ? formatChord(cell.symbol) : cell.kind === 'hold' ? '.' : NO_CHORD
  const barText = (bar: ProgressionBar): string =>
    bar.kind === 'repeat' ? '%' : bar.cells.map(cellText).join(' ')
  return progression.blocks
    .map(({ bars, times }) => {
      const text = `| ${bars.map(barText).join(' | ')} |`
      return times === 1 ? text : `[ ${text} ] x${times}`
    })
    .join(' ')
}

/** Si la progresión tiene algún acorde (no solo `N.C.`). */
export function hasChords(progression: Progression): boolean {
  return progression.blocks.some(({ bars }) =>
    bars.some((bar) => bar.kind === 'cells' && bar.cells.some((cell) => cell.kind === 'chord'))
  )
}
