import { Chord } from 'tonal'
import { analyseChord } from './format/chord'
import { STEPS, type Alter, type KeyValue, type Mode } from './format/types'
import { parseProgression, stringifyProgression } from './progression'
import {
  asciiNote,
  hasRealSignature,
  isInScale,
  isRareName,
  noteFifths,
  noteFromFifths,
  pitchClassOfFifths,
  sameMode,
  scaleNameOf,
  settle,
  signatureFifths,
  spellingKey,
  tonicFifths
} from './spelling'

/**
 * Transporte de los acordes y el ámbito de la ficha (`docs/musica/ficha.md`
 * §6.2; H-038). Solo cambia cómo se ven: lo guardado sigue en la tonalidad
 * original. Lo que no se puede analizar se devuelve tal cual, sin lanzar.
 */

/** Transporte de una tonalidad a otra del mismo modo. */
export interface Transposition {
  from: KeyValue
  to: KeyValue
  /** Semitonos que se suman a cada nota: de −5 a 6. */
  semitones: number
}

/**
 * Semitonos entre dos tónicas por el sentido más corto (−5 a 6), o `null` si
 * alguna no es válida. El **tritono** está igual de lejos en los dos sentidos:
 * se transporta siempre **hacia arriba** (+6), para no llevar la melodía a la
 * zona de la mano izquierda. Por eso deshacerlo es restar los semitonos, no
 * volver a calcularlos con las tónicas al revés.
 */
export function transpositionSemitones(fromTonic: string, toTonic: string): number | null {
  const from = tonicFifths(fromTonic)
  const to = tonicFifths(toTonic)
  if (from === null || to === null) return null
  const up = (pitchClassOfFifths(to) - pitchClassOfFifths(from) + 12) % 12
  return up > 6 ? up - 12 : up
}

/** Transporte entre dos tonalidades, o `null` si no son del mismo modo (§6.2). */
export function transpositionBetween(from: KeyValue, to: KeyValue): Transposition | null {
  const semitones = transpositionSemitones(from.tonic, to.tonic)
  return semitones === null || !sameMode(from.mode, to.mode) ? null : { from, to, semitones }
}

/** Quintas que se suman a cada nombre: así se conservan los grados. */
function fifthsBetween({ from, to }: Transposition): number {
  return (tonicFifths(to.tonic) ?? 0) - (tonicFifths(from.tonic) ?? 0)
}

/** Alteraciones desde las que se admiten mi♯, si♯, do♭ y fa♭ como fundamental de un acorde. */
const RARE_CHORD_SIGNATURE = 4

/**
 * Transporta un símbolo de acorde (fundamental y bajo) y lo escribe en la
 * tonalidad de destino: de mi a mi♭ mayor, `B` → `Bb` y `C#m` → `Cm`.
 *
 * - Fundamental: su nombre en la escala de destino (regla 1) o, si es
 *   cromática, el mismo grado (♭VI sigue siendo ♭VI). Solo cambia por su
 *   enarmónica si queda una doble alteración o un nombre raro (regla 5).
 * - Bajo: conserva su intervalo con la fundamental (regla 2): `C#/E#`, no `C#/F`.
 * - `N.C.` y lo que no es un acorde se devuelven igual.
 */
export function transposeChord(symbol: string, transposition: Transposition): string {
  const analysed = analyseChord(symbol)
  const key = spellingKey(transposition.to)
  if (analysed?.kind !== 'chord' || !key) return symbol
  const shift = fifthsBetween(transposition)

  const moved = noteFifths(analysed.root) + shift
  const root =
    scaleNameOf(pitchClassOfFifths(moved), key) ?? settle(moved, key, RARE_CHORD_SIGNATURE)
  const text = `${asciiNote(noteFromFifths(root))}${safeSuffix(symbol)}`
  if (!analysed.bass) return text

  // Si la fundamental ha cambiado de nombre, el bajo cambia con ella (si𝄫/re♭ → la/do♯).
  const respelled = root - moved
  let bass = settle(noteFifths(analysed.bass) + shift + respelled, key, 0)
  const simple = bass + (bass > 0 ? -12 : 12)
  if (respelled !== 0 && isRareName(bass) && isInScale(simple, key)) bass = simple
  return `${text}/${asciiNote(noteFromFifths(bass))}`
}

/**
 * Tipo del acorde (`m7`, `maj7`). `b9sus` empieza por una alteración que, tras
 * otra fundamental, se leería como suya (`D` + `b9sus` = re♭): se usa otro nombre
 * del mismo tipo (`7b9sus`).
 */
function safeSuffix(symbol: string): string {
  const suffix = Chord.tokenize(symbol)[1] ?? ''
  if (!/^[#b]/.test(suffix)) return suffix
  return Chord.get(symbol).aliases.find((alias) => /^[^#b]/.test(alias)) ?? suffix
}

/** Transporta una progresión (`N.C.`, `%`, `.` y las repeticiones no cambian). */
export function transposeProgression(text: string, transposition: Transposition): string {
  const result = parseProgression(text)
  if (!result.ok) return text
  return stringifyProgression(result.progression, (symbol) => transposeChord(symbol, transposition))
}

/**
 * Transporta una tonalidad (la de una sección que modula) el mismo intervalo.
 * Si no tuviera una armadura real, se escribe con su enarmónica: de do a re♭
 * mayor, una sección en mi♭ mayor pasa a mi mayor, no a fa♭ mayor.
 */
export function transposeKey(key: KeyValue, transposition: Transposition): KeyValue {
  const tonic = tonicFifths(key.tonic)
  const signature = signatureFifths(key)
  if (tonic === null || signature === null) return key
  let shift = fifthsBetween(transposition)
  while (Math.abs(signature + shift) > 7) shift += signature + shift > 0 ? -12 : 12
  return { ...key, tonic: asciiNote(noteFromFifths(tonic + shift)) }
}

/**
 * Transporta los acordes de la canción. Los de una sección que modula se
 * escriben en la tonalidad de esa sección.
 */
export function transposeChords<S extends { key: KeyValue | null; progression: string | null }>(
  value: { sections: readonly S[] },
  transposition: Transposition
): { sections: S[] } {
  return {
    sections: value.sections.map((section) => {
      const key = section.key && transposeKey(section.key, transposition)
      const own =
        section.key && key ? { ...transposition, from: section.key, to: key } : transposition
      return {
        ...section,
        key,
        progression: section.progression && transposeProgression(section.progression, own)
      }
    })
  }
}

/** Transporta el ámbito de la melodía. Los nombres los pone `spellInKey` con `to`. */
export function transposeRange(
  range: { lowest: number; highest: number },
  { semitones }: Transposition
): { lowest: number; highest: number } {
  return { lowest: range.lowest + semitones, highest: range.highest + semitones }
}

/**
 * Tonalidades de un modo con armadura real (15), ordenadas por altura desde do;
 * de dos enarmónicas, primero la de sostenidos.
 */
export function keysOfMode(mode: Mode): KeyValue[] {
  return STEPS.flatMap((step) =>
    ([0, 1, -1] as const satisfies readonly Alter[]).map((alter) => noteFifths({ step, alter }))
  )
    .filter((fifths) => hasRealSignature({ tonic: asciiNote(noteFromFifths(fifths)), mode }))
    .sort((a, b) => pitchClassOfFifths(a) - pitchClassOfFifths(b) || b - a)
    .map((fifths) => ({ tonic: asciiNote(noteFromFifths(fifths)), mode }))
}
