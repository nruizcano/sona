/**
 * Funciones puras y deterministas de teoría y notación (ADR 0002 D6, ADR 0004).
 * Implementa `front`, diseña el `musicologo` (`docs/musica/`); `back` las consume
 * en import/export. Sin Node ni DOM. El formateo por idioma está en `./format`.
 */
export { accidentalsToDisplay, type ShownAccidental, type StaffContext } from './accidentals'
export { beamGroups } from './beams'
export { chordDegree } from './degrees'
export { normalizeDocument, normalizeStaff, normalizeVoice } from './normalize'
export { toNotatedDurations, type NotatedKind } from './notatedDurations'
export { toPlaybackNotes, type PlaybackNote } from './playback'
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
export { spellMeasures, spellPitch, type SpellingContext } from './spellPitch'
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
