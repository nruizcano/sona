import { add, compare, ZERO, type Fraction } from '../domain/fraction'
import {
  durationOf,
  type Id,
  type KeySignature,
  type Note,
  type StaffMeasure,
  type VoiceEvent
} from '../domain/score'
import type { Alter, Step } from './format/types'
import { signatureAlter, signatureFifths } from './spelling'

/**
 * Qué alteraciones se ven (`docs/musica/ortografia.md` §4). `cautionary` es la de
 * cortesía: no hace falta, pero evita dudas.
 */
export type ShownAccidental = 'accidental' | 'cautionary'

export interface StaffContext {
  staff: StaffMeasure
  key: KeySignature
}

interface PlacedNote {
  note: Note
  start: Fraction
  /** Sigue ligada a la nota anterior de su voz. */
  continues: boolean
}

function placeNotes(staff: StaffMeasure, previous: StaffMeasure | undefined): PlacedNote[] {
  return staff.voices
    .flatMap((voice, voiceIndex) => {
      let position = ZERO
      let before: VoiceEvent | undefined = previous?.voices[voiceIndex]?.events.at(-1)
      return voice.events.flatMap((event): PlacedNote[] => {
        const start = position
        const tied = before
        position = add(position, durationOf(event.value))
        before = event
        if (event.kind === 'rest') return []
        return event.notes.map((note) => ({
          note,
          start,
          continues:
            tied?.kind === 'chord' &&
            tied.notes.some((other) => other.tieToNext && other.midi === note.midi)
        }))
      })
    })
    .sort((a, b) => compare(a.start, b.start))
}

/** Letras alteradas en un compás respecto a su armadura, y con qué alteraciones. */
function alteredLetters({ staff, key }: StaffContext): Map<Step, Set<Alter>> {
  const signature = signatureOf(key)
  const altered = new Map<Step, Set<Alter>>()
  for (const { note } of placeNotes(staff, undefined)) {
    const { step, alter } = note.spelling
    if (alter === signatureAlter(step, signature)) continue
    altered.set(step, (altered.get(step) ?? new Set()).add(alter))
  }
  return altered
}

function signatureOf(key: KeySignature): number {
  const signature = signatureFifths(key)
  if (signature === null) throw new RangeError(`Tónica no válida: ${key.tonic}`)
  return signature
}

/**
 * Notas de un pentagrama que muestran su alteración en un compás, por
 * identificador. Las dos voces comparten lo ya escrito. `previous` es el mismo
 * pentagrama en el compás anterior, para las ligaduras y las de cortesía.
 */
export function accidentalsToDisplay(
  staff: StaffMeasure,
  key: KeySignature,
  previous?: StaffContext
): Map<Id, ShownAccidental> {
  const signature = signatureOf(key)
  const shown = new Map<Id, ShownAccidental>()
  /** Lo escrito en el compás, por letra y octava. */
  const written = new Map<Step, Map<number, Alter>>()
  const pending = previous ? alteredLetters(previous) : new Map<Step, Set<Alter>>()

  for (const { note, continues } of placeNotes(staff, previous?.staff)) {
    if (continues) continue
    const { step, alter, octave } = note.spelling
    const octaves = written.get(step) ?? new Map<number, Alter>()
    const current = octaves.get(octave)

    const needed = alter !== (current ?? signatureAlter(step, signature))
    const afterPrevious = [...(pending.get(step) ?? [])].some((other) => other !== alter)
    const otherOctave =
      current === undefined && [...octaves.values()].some((other) => other !== alter)
    pending.delete(step)

    let display: ShownAccidental | null = null
    if (needed) display = 'accidental'
    else if (afterPrevious || otherOctave) display = 'cautionary'
    if (note.accidentalDisplay === 'force') display = 'accidental'
    if (note.accidentalDisplay === 'cautionary') display = 'cautionary'
    // Si se oculta, no cuenta como escrita: la siguiente la mostrará.
    if (note.accidentalDisplay === 'hide') display = null
    if (!display) continue
    shown.set(note.id, display)
    octaves.set(octave, alter)
    written.set(step, octaves)
  }
  return shown
}
