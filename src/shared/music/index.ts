/**
 * Funciones puras y deterministas de teoría y notación (ADR 0002 D6, ADR 0004).
 * Implementa `front`, diseña el `musicologo` (`docs/musica/`); `back` las consume
 * en import/export. Sin Node ni DOM. El formateo por idioma está en `./format`.
 */
export { chordDegree } from './degrees'
export {
  MAX_BLOCK_REPEATS,
  PROGRESSION_ERROR_CODES,
  PROGRESSION_MAX_LENGTH,
  hasChords,
  parseProgression,
  parseProgressionInput,
  stringifyProgression,
  type Progression,
  type ProgressionBar,
  type ProgressionBlock,
  type ProgressionCell,
  type ProgressionError,
  type ProgressionErrorCode,
  type ProgressionResult
} from './progression'
export { sameMode, spellInKey } from './spelling'
export {
  keysOfMode,
  transposeChord,
  transposeChords,
  transposeKey,
  transposeProgression,
  transposeRange,
  transpositionBetween,
  transpositionSemitones,
  type Transposition
} from './transpose'
