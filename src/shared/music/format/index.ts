/**
 * Formateo musical por idioma (ADR 0012 D8, `docs/musica/terminologia.md`).
 * Código puro (sin Node, DOM ni React): lo usan el renderer (pantallas,
 * cifrado sobre la partitura) y `main` (textos de exportación, ADR 0012 D10).
 * Implementa `front`; `back` lo consume.
 */
export {
  createMusicFormatter,
  capitalizeFirst,
  type MusicFormatter,
  type SectionInput
} from './formatter'
export { parseChordInput, parsePitchInput } from './parse'
export { InvalidChordSymbolError, NO_CHORD, isValidChordSymbol } from './chord'
export { ACCIDENTAL_GLYPHS, accidentalGlyphsToAscii, midiOf } from './pitch'
export { MUSIC_TERMS, type MusicTermId, type MusicTerms } from './terms'
export {
  COUNT_UNITS,
  DURATION_BASES,
  MODES,
  SECTION_TYPES,
  STEPS,
  type Alter,
  type CountUnit,
  type DurationBase,
  type DurationValue,
  type Hand,
  type KeyValue,
  type Mode,
  type MusicFormatOptions,
  type PitchSpelling,
  type SectionType,
  type Step,
  type TextContext,
  type Tuplet
} from './types'
