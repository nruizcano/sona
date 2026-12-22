import { Chord, Scale } from 'tonal'
import { analyseChord } from './format/chord'
import { ACCIDENTAL_GLYPHS, parseAsciiNote } from './format/pitch'
import type { KeyValue } from './format/types'

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const

/** Sufijo del grado cuando no es el del acorde sin la `m` inicial. */
const DEGREE_SUFFIXES: Readonly<Record<string, string>> = {
  'm7♭5': 'ø7',
  'm(maj7)': '(maj7)'
}

/**
 * Grado de un acorde en una tonalidad (`docs/musica/ficha.md` §3.2; minúscula
 * para menor y disminuido, `terminologia.md` §9, decisión 6): en do mayor,
 * `Am` → "vi", `G7` → "V7", `Bb` → "♭VII", `Fm` → "iv", `Bm7b5` → "viiø7".
 *
 * La alteración es respecto a la **escala de la propia tonalidad**: en la menor,
 * `F` → "VI" y `G#dim` → "♯vii°". No se muestra el bajo (`C/E` → "I") ni se
 * detectan dominantes secundarias (`E7` en do → "III7").
 *
 * `null` si el símbolo o la tonalidad no son válidos, o si es `N.C.`.
 */
export function chordDegree(symbol: string, key: KeyValue): string | null {
  const analysed = analyseChord(symbol)
  if (analysed?.kind !== 'chord') return null
  const scale = Scale.get(`${key.tonic} ${key.mode}`).notes.map(parseAsciiNote)
  const index = scale.findIndex((note) => note?.step === analysed.root.step)
  const diatonic = scale[index]
  const roman = ROMAN[index]
  if (!diatonic || !roman) return null

  const difference = analysed.root.alter - diatonic.alter
  const accidental =
    difference >= 0
      ? ACCIDENTAL_GLYPHS.sharp.repeat(difference)
      : ACCIDENTAL_GLYPHS.flat.repeat(-difference)
  const { quality } = Chord.get(symbol)
  const minor = quality === 'Minor' || quality === 'Diminished'
  const suffix =
    DEGREE_SUFFIXES[analysed.suffix] ??
    (minor ? analysed.suffix.replace(/^m(?!aj)/, '') : analysed.suffix)
  return `${accidental}${minor ? roman.toLowerCase() : roman}${suffix}`
}
