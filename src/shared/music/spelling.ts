import { parseAsciiNote, alterToAscii } from './format/pitch'
import type { Alter, KeyValue, Mode, PitchSpelling, Step } from './format/types'

/**
 * Ortografía de notas sueltas según la tonalidad (`docs/musica/ortografia.md`).
 * Se calcula en **quintas** (do = 0, sol = 1, fa = −1, si♭ = −2…): cada nombre
 * tiene su número, transportar es sumar y una enarmonía está a 12 quintas.
 */

const STEPS_BY_FIFTHS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'] as const satisfies readonly Step[]

/** Quintas de cada modo respecto al mayor de la misma tónica (menor: tres bemoles más). */
const MODE_FIFTHS: Readonly<Record<Mode, number>> = {
  major: 0,
  ionian: 0,
  lydian: 1,
  mixolydian: -1,
  dorian: -2,
  minor: -3,
  aeolian: -3,
  phrygian: -4,
  locrian: -5
}

/** Máximo de alteraciones de una armadura real (do♯ mayor, do♭ mayor). */
const MAX_SIGNATURE = 7

/** Nota sin octava. */
export type NoteName = Pick<PitchSpelling, 'step' | 'alter'>

export function noteFifths({ step, alter }: NoteName): number {
  return STEPS_BY_FIFTHS.indexOf(step) - 1 + 7 * alter
}

function noteOf(fifths: number): { step: Step; alter: number } {
  const alter = Math.floor((fifths + 1) / 7)
  return { step: STEPS_BY_FIFTHS[fifths + 1 - 7 * alter] ?? 'C', alter }
}

/** Nota de un número de quintas. Solo con lo que devuelve `settle` (como mucho, dobles). */
export function noteFromFifths(fifths: number): NoteName {
  const { step, alter } = noteOf(fifths)
  return { step, alter: alter as Alter }
}

export function asciiNote({ step, alter }: NoteName): string {
  return `${step}${alterToAscii(alter)}`
}

/** Nombre completo de una nota MIDI. La octava es de la letra: el si♯ que suena como do4 es si♯3. */
export function spellingFromFifths(
  fifths: number,
  midi: number
): PitchSpelling & { octave: number } {
  const note = noteFromFifths(fifths)
  return { ...note, octave: Math.floor((midi - note.alter) / 12) - 1 }
}

/** Alteración que da la armadura a una letra: en re mayor, fa → 1. */
export function signatureAlter(step: Step, signature: number): Alter {
  return Math.ceil((signature - 1 - noteFifths({ step, alter: 0 })) / 7) as Alter
}

/** Clase de altura (do = 0) de un número de quintas. */
export function pitchClassOfFifths(fifths: number): number {
  return (((fifths * 7) % 12) + 12) % 12
}

/** Quintas de la tónica, o `null` si no es una nota. */
export function tonicFifths(tonic: string): number | null {
  const note = parseAsciiNote(tonic)
  return note && noteFifths(note)
}

/** Alteraciones de la armadura (positivo = sostenidos) de cualquier modo, o `null`. */
export function signatureFifths({ tonic, mode }: KeyValue): number | null {
  const fifths = tonicFifths(tonic)
  return fifths === null ? null : fifths + MODE_FIFTHS[mode]
}

/** La tonalidad se puede escribir con una armadura real (7 alteraciones como mucho). */
export function hasRealSignature(key: KeyValue): boolean {
  const fifths = signatureFifths(key)
  return fifths !== null && Math.abs(fifths) <= MAX_SIGNATURE
}

/** Mayor y jónico (o menor y eólico) son el mismo modo con otro nombre. */
export function sameMode(a: Mode, b: Mode): boolean {
  return MODE_FIFTHS[a] === MODE_FIFTHS[b]
}

/** Tonalidad lista para deletrear: tónica y armadura en quintas. */
export interface SpellingKey {
  tonic: number
  signature: number
}

export function spellingKey(key: KeyValue): SpellingKey | null {
  const tonic = tonicFifths(key.tonic)
  return tonic === null ? null : { tonic, signature: tonic + MODE_FIFTHS[key.mode] }
}

/**
 * Regla 1: la nota es de la escala. En menor, también el 6.º y el 7.º elevados
 * (menor melódica y armónica): mi♯ es la sensible de fa♯ menor.
 */
export function isInScale(fifths: number, { tonic, signature }: SpellingKey): boolean {
  const offset = fifths - signature
  if (offset >= -1 && offset <= 5) return true
  const isMinor = tonic - signature === 3
  return isMinor && (fifths - tonic === 3 || fifths - tonic === 5)
}

/** mi♯, si♯, do♭ y fa♭: suenan como una tecla blanca con otro nombre. */
export function isRareName(fifths: number): boolean {
  return fifths === 11 || fifths === 12 || fifths === -7 || fifths === -8
}

/**
 * Regla 5: cambia por su enarmónica sencilla una doble alteración o un nombre
 * raro si no es de la escala. Los raros se dejan en armaduras de al menos
 * `rareFrom` alteraciones. Las dobles se quitan siempre (la♮, no si𝄫, en re♭
 * mayor): la regla las permite desde 5 alteraciones, pero se leen peor.
 */
export function settle(fifths: number, key: SpellingKey, rareFrom: number): number {
  let result = fifths
  while (Math.abs(noteOf(result).alter) > 1 && !isInScale(result, key)) {
    result += result > 0 ? -12 : 12
  }
  if (isRareName(result) && !isInScale(result, key) && Math.abs(key.signature) < rareFrom) {
    result += result > 0 ? -12 : 12
  }
  return result
}

/** El nombre que tiene en la escala una clase de altura, en quintas, o `null` si es cromática. */
export function scaleNameOf(pitchClass: number, key: SpellingKey): number | null {
  for (let fifths = key.signature - 1; fifths <= key.tonic + 5; fifths += 1) {
    if (pitchClassOfFifths(fifths) === pitchClass && isInScale(fifths, key)) return fifths
  }
  return null
}

/**
 * Regla 4: nombre de una nota cromática sin contexto, en quintas desde la
 * tónica, por semitonos sobre ella (♭3, ♯4, ♭6, ♭7…). El semitono 1 depende del
 * modo: ♯1 en mayor (V/ii) y ♭2 en menor (napolitana).
 */
const DEFAULT_OFFSETS = [0, 7, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5] as const
const FLAT_SECOND = -5

/** Alteraciones desde las que se admiten mi♯, si♯, do♭ y fa♭ en una nota sin acorde. */
export const RARE_NOTE_SIGNATURE = 5

/**
 * Nombre de una nota MIDI suelta (sin acorde ni voz) en una tonalidad: reglas
 * 1, 4 y 5. 65 es fa en do mayor y mi♯ en fa♯ mayor. `null` si la tónica no es válida.
 */
export function spellInKey(
  midi: number,
  key: KeyValue
): (PitchSpelling & { octave: number }) | null {
  const spelling = spellingKey(key)
  if (!spelling) return null
  const pitchClass = ((midi % 12) + 12) % 12
  const semitones = (pitchClass - pitchClassOfFifths(spelling.tonic) + 12) % 12
  const minorThird = spelling.signature - spelling.tonic <= -2
  const offset = semitones === 1 && minorThird ? FLAT_SECOND : (DEFAULT_OFFSETS[semitones] ?? 0)
  const fifths =
    scaleNameOf(pitchClass, spelling) ??
    settle(spelling.tonic + offset, spelling, RARE_NOTE_SIGNATURE)
  return spellingFromFifths(fifths, midi)
}
