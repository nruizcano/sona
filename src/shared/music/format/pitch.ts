import { STEPS, type Alter, type PitchSpelling, type Step } from './types'

/** Semitonos de cada letra sobre do (`terminologia.md` §2.1). */
const STEP_SEMITONES: Readonly<Record<Step, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** Glifos de las alteraciones (`terminologia.md` §1.2). */
export const ACCIDENTAL_GLYPHS = {
  doubleFlat: '\u{1D12B}', // 𝄫
  flat: '♭', // ♭
  natural: '♮', // ♮
  sharp: '♯', // ♯
  doubleSharp: '\u{1D12A}' // 𝄪
} as const

export type AccidentalName = keyof typeof ACCIDENTAL_GLYPHS

/** Nombre de la alteración (clave de las tablas de términos), o `null` si es natural. */
export function accidentalName(alter: Alter, explicitNatural = false): AccidentalName | null {
  switch (alter) {
    case -2:
      return 'doubleFlat'
    case -1:
      return 'flat'
    case 1:
      return 'sharp'
    case 2:
      return 'doubleSharp'
    case 0:
      return explicitNatural ? 'natural' : null
  }
}

/**
 * Glifo de una alteración. Con `asciiFallback`, 𝄪 y 𝄫 se escriben ♯♯ y ♭♭
 * (la `x` no se usa en pantalla: "fax4" no se lee como una nota).
 */
export function accidentalGlyph(name: AccidentalName | null, asciiFallback = false): string {
  if (name === null) return ''
  if (asciiFallback && name === 'doubleSharp') return ACCIDENTAL_GLYPHS.sharp.repeat(2)
  if (asciiFallback && name === 'doubleFlat') return ACCIDENTAL_GLYPHS.flat.repeat(2)
  return ACCIDENTAL_GLYPHS[name]
}

/** Alteración ASCII (`#`, `##`, `x`, `b`, `bb`, o vacía) → número. */
export function alterFromAscii(accidental: string): Alter | null {
  switch (accidental) {
    case '':
      return 0
    case '#':
      return 1
    case '##':
    case 'x':
      return 2
    case 'b':
      return -1
    case 'bb':
      return -2
    default:
      return null
  }
}

/** Número → alteración ASCII de Tonal y del modelo (`#`, `##`, `b`, `bb`). */
export function alterToAscii(alter: Alter): string {
  return alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)
}

/** Sustituye los glifos de alteración por su forma ASCII (♯ → #, 𝄫 → bb…). */
export function accidentalGlyphsToAscii(text: string): string {
  return text
    .replaceAll(ACCIDENTAL_GLYPHS.doubleSharp, '##')
    .replaceAll(ACCIDENTAL_GLYPHS.doubleFlat, 'bb')
    .replaceAll(ACCIDENTAL_GLYPHS.sharp, '#')
    .replaceAll(ACCIDENTAL_GLYPHS.flat, 'b')
    .replaceAll(ACCIDENTAL_GLYPHS.natural, '')
}

/** Sustituye `#` y `b` delante de un número por ♯ y ♭ (`7#9` → `7♯9`, `m7b5` → `m7♭5`). */
export function chordSuffixGlyphs(suffix: string): string {
  return suffix.replace(/([#b])(?=\d)/g, (accidental) =>
    accidental === '#' ? ACCIDENTAL_GLYPHS.sharp : ACCIDENTAL_GLYPHS.flat
  )
}

function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value)
}

/**
 * Nota en ASCII del modelo y de Tonal (`Eb`, `C#`, `C##`, `Fbb`), sin octava,
 * → letra y alteración. `null` si no es válida.
 */
export function parseAsciiNote(text: string): { step: Step; alter: Alter } | null {
  const match = /^([A-G])(##|bb|#|b|x)?$/.exec(text)
  if (!match?.[1] || !isStep(match[1])) return null
  const alter = alterFromAscii(match[2] ?? '')
  return alter === null ? null : { step: match[1], alter }
}

/** Posición diatónica: octava × 7 + índice de la letra (do4 = 28). */
export function diatonicIndex(spelling: PitchSpelling): number {
  return requireOctave(spelling) * 7 + STEPS.indexOf(spelling.step)
}

/**
 * Número MIDI de una nota deletreada: `12 × (octava + 1) + semitonos(letra) + alter`.
 * La octava pertenece a la letra: si♯3 = 60, do♭4 = 59.
 */
export function midiOf(spelling: PitchSpelling): number {
  return 12 * (requireOctave(spelling) + 1) + STEP_SEMITONES[spelling.step] + spelling.alter
}

function requireOctave(spelling: PitchSpelling): number {
  if (spelling.octave === undefined) {
    throw new Error(`La nota ${spelling.step}${alterToAscii(spelling.alter)} no tiene octava`)
  }
  return spelling.octave
}
