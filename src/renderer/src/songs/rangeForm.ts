import { MAX_RANGE_MIDI, MIN_RANGE_MIDI, type MelodyRangeValue } from '@shared/domain/songFacts'
import {
  accidentalGlyphsToAscii,
  midiOf,
  parsePitchInput,
  type KeyValue,
  type MusicFormatter
} from '@shared/music/format'
import { rangeNote } from './keyView'

/** Lógica pura del ámbito de la melodía (P3; SONA-39, H-037): leer lo tecleado y los avisos. */

export type RangeNoteError = 'required' | 'invalid' | 'octave' | 'outOfRange'
type RangeNoteResult = { ok: true; midi: number } | { ok: false; error: RangeNoteError }

/** Una nota tecleada, con su octava ("la3", "F#4") → MIDI o el motivo del error. */
export function readRangeNote(text: string, fmt: MusicFormatter): RangeNoteResult {
  if (text.trim() === '') return { ok: false, error: 'required' }
  const pitch = parsePitchInput(text, fmt.options)
  if (!pitch) return { ok: false, error: 'invalid' }
  if (pitch.octave === undefined) return { ok: false, error: 'octave' }
  const midi = midiOf(pitch)
  return midi < MIN_RANGE_MIDI || midi > MAX_RANGE_MIDI
    ? { ok: false, error: 'outOfRange' }
    : { ok: true, midi }
}

export type RangeForm =
  | { ok: true; value: MelodyRangeValue }
  | { ok: false; lowest: RangeNoteError | null; highest: RangeNoteError | 'order' | null }

/** Los dos campos. Si están al revés, el error va en la nota más aguda. */
export function readRangeForm(lowest: string, highest: string, fmt: MusicFormatter): RangeForm {
  const low = readRangeNote(lowest, fmt)
  const high = readRangeNote(highest, fmt)
  if (!low.ok || !high.ok) {
    return { ok: false, lowest: low.ok ? null : low.error, highest: high.ok ? null : high.error }
  }
  if (low.midi > high.midi) return { ok: false, lowest: null, highest: 'order' }
  return { ok: true, value: { lowest: low.midi, highest: high.midi } }
}

/** Nota guardada → texto para editarla, con signos que se teclean ("sib3", "F#4"). */
export function editableRangeNote(midi: number, key: KeyValue | null, fmt: MusicFormatter): string {
  return accidentalGlyphsToAscii(fmt.pitch(rangeNote(midi, key), { context: 'inline' }))
}

/** Límites orientativos de la mano derecha (`ficha.md` §6.1): do4, do6 y dos octavas. */
export const COMFORTABLE_LOWEST = 60
export const COMFORTABLE_HIGHEST = 84
const COMFORTABLE_SPAN = 24

export type RangeHint = 'low' | 'high' | 'wide'

/** Avisos para tocar la melodía con la mano derecha, con el ámbito tal como se ve. */
export function rangeHints({ lowest, highest }: MelodyRangeValue): RangeHint[] {
  const hints: RangeHint[] = []
  if (lowest < COMFORTABLE_LOWEST) hints.push('low')
  if (highest > COMFORTABLE_HIGHEST) hints.push('high')
  if (highest - lowest > COMFORTABLE_SPAN) hints.push('wide')
  return hints
}
