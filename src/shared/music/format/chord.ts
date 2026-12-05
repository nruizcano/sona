import { Chord } from 'tonal'
import type { MusicTerms } from './terms'
import { chordSuffixGlyphs, parseAsciiNote } from './pitch'
import type { Alter, Step } from './types'

/** Símbolo de "sin acorde" en los datos (`terminologia.md` §5.2). */
export const NO_CHORD = 'N.C.'

type ChordQualityKey = keyof MusicTerms['chords']['qualities']

/**
 * Estilo visible de Sona para cada tipo de acorde de Tonal (`terminologia.md`
 * §5.2): `maj7`, `m`, `°`, `+`, `m7♭5`, `m(maj7)`. El resto de tipos se
 * muestra con el sufijo tal como está en los datos (con ♯ y ♭).
 */
const QUALITY_BY_TONAL_TYPE: Readonly<
  Record<string, { suffix: string; quality: ChordQualityKey }>
> = {
  major: { suffix: '', quality: 'major' },
  minor: { suffix: 'm', quality: 'minor' },
  'dominant seventh': { suffix: '7', quality: 'dominantSeventh' },
  'major seventh': { suffix: 'maj7', quality: 'majorSeventh' },
  'minor seventh': { suffix: 'm7', quality: 'minorSeventh' },
  'minor/major seventh': { suffix: 'm(maj7)', quality: 'minorMajorSeventh' },
  'half-diminished': { suffix: 'm7♭5', quality: 'halfDiminished' },
  diminished: { suffix: '°', quality: 'diminished' },
  'diminished seventh': { suffix: '°7', quality: 'diminishedSeventh' },
  augmented: { suffix: '+', quality: 'augmented' },
  'suspended fourth': { suffix: 'sus4', quality: 'suspendedFourth' },
  'suspended second': { suffix: 'sus2', quality: 'suspendedSecond' },
  sixth: { suffix: '6', quality: 'sixth' },
  'dominant ninth': { suffix: '9', quality: 'ninth' },
  'dominant sharp ninth': { suffix: '7♯9', quality: 'dominantSharpNinth' },
  // Tonal no da nombre de tipo a "add9": se reconoce por su alias.
  Madd9: { suffix: 'add9', quality: 'addNine' }
}

export interface ChordNote {
  step: Step
  alter: Alter
}

/** Acorde analizado, listo para formatear. */
export type AnalysedChord =
  | { kind: 'noChord' }
  | {
      kind: 'chord'
      root: ChordNote
      /** Sufijo visible, con ♯ y ♭ (`m7♭5`, `°7`, `add9`). */
      suffix: string
      /** Clave de la forma larga, si Sona la conoce. */
      quality: ChordQualityKey | null
      bass: ChordNote | null
    }

/** Error de validación: el símbolo no es un acorde que Tonal sepa analizar. */
export class InvalidChordSymbolError extends Error {
  override readonly name = 'InvalidChordSymbolError'
  constructor(readonly symbol: string) {
    super(`Símbolo de acorde no válido: "${symbol}"`)
  }
}

/**
 * Analiza un símbolo ASCII del modelo (`F#m7`, `Bb/D`, `N.C.`) con Tonal.
 * Devuelve `null` si Tonal no lo reconoce (`Hm`, `C/X`).
 */
export function analyseChord(symbol: string): AnalysedChord | null {
  if (symbol === NO_CHORD) return { kind: 'noChord' }
  const chord = Chord.get(symbol)
  if (chord.empty || !chord.tonic) return null
  const [tonic, typeText = '', bassText = ''] = Chord.tokenize(symbol)
  const root = parseAsciiNote(tonic ?? '')
  if (!root) return null
  let bass: ChordNote | null = null
  if (bassText) {
    bass = parseAsciiNote(bassText)
    if (!bass) return null
  }
  const known = QUALITY_BY_TONAL_TYPE[chord.type] ?? QUALITY_BY_TONAL_TYPE[chord.aliases[0] ?? '']
  return {
    kind: 'chord',
    root,
    suffix: known?.suffix ?? chordSuffixGlyphs(typeText),
    quality: known?.quality ?? null,
    bass
  }
}

/** `true` si Tonal reconoce el símbolo (o es `N.C.`). */
export function isValidChordSymbol(symbol: string): boolean {
  return analyseChord(symbol) !== null
}
