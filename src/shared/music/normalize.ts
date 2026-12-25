import { emptyVoice } from '../domain/createScore'
import { add, equals, subtract, sum, ZERO, type Fraction } from '../domain/fraction'
import {
  durationOf,
  measureContexts,
  timeSignatureDuration,
  voiceDuration,
  type Id,
  type Measure,
  type MeasureContext,
  type NoteValue,
  type RestEvent,
  type ScoreDocument,
  type StaffMeasure,
  type StaffPair,
  type Voice,
  type VoiceEvent
} from '../domain/score'
import { toNotatedDurations } from './notatedDurations'

/**
 * Dejar la partitura bien escrita tras cada cambio (ADR 0002 D2, reglas 4 y 5).
 * Lo que ya está bien se devuelve tal cual, el mismo objeto: así solo se redibuja
 * lo que cambia.
 */

type NormalizeContext = Pick<MeasureContext, 'time' | 'length'>

function isPlainRest(event: VoiceEvent): event is RestEvent {
  return event.kind === 'rest' && !event.value.tuplet
}

function sameValue(a: NoteValue, b: NoteValue): boolean {
  return a.base === b.base && a.dots === b.dots
}

/** Vuelve a escribir unos silencios seguidos. Conserva los identificadores que puede. */
function rewriteRests(rests: RestEvent[], values: NoteValue[], newId: () => Id): RestEvent[] {
  const same =
    rests.length === values.length && rests.every((r, i) => sameValue(r.value, values[i]!))
  if (same) return rests
  const hidden = rests[0]?.hidden
  return values.map((value, index) => ({
    kind: 'rest',
    id: rests[index]?.id ?? newId(),
    value,
    ...(hidden ? { hidden } : {})
  }))
}

/**
 * Llena con silencios lo que falte al final, junta los silencios seguidos y los
 * escribe según el compás. Los ocultos no se juntan con los visibles. Lanza si la
 * voz se pasa del compás: qué quitar lo decide quien edita.
 */
export function normalizeVoice(
  voice: Voice,
  { time, length }: NormalizeContext,
  newId: () => Id
): Voice {
  const missing = subtract(length, voiceDuration(voice))
  if (missing.n < 0) throw new RangeError('La voz no cabe en el compás')
  // Una anacrusa ocupa el final de un compás completo.
  const offset = subtract(timeSignatureDuration(time), length)

  const events: VoiceEvent[] = []
  let run: RestEvent[] = []
  let position = ZERO
  let runStart = ZERO
  const closeRun = (extra: Fraction = ZERO): void => {
    const duration = add(sum(run.map((rest) => durationOf(rest.value))), extra)
    if (duration.n === 0) return
    if (equals(duration, length)) {
      const values = emptyVoice(length, () => '').events.map((event) => event.value)
      events.push(...rewriteRests(run, values, newId))
    } else {
      const values = toNotatedDurations(add(offset, runStart), duration, time, 'rest')
      events.push(...rewriteRests(run, values, newId))
    }
    run = []
  }

  for (const event of voice.events) {
    const joins = isPlainRest(event) && (!run[0] || !run[0].hidden === !event.hidden)
    if (!joins) closeRun()
    if (isPlainRest(event)) {
      if (run.length === 0) runStart = position
      run.push(event)
    } else {
      events.push(event)
    }
    position = add(position, durationOf(event.value))
  }
  if (missing.n > 0 && run[0]?.hidden) closeRun()
  if (run.length === 0) runStart = position
  closeRun(missing)

  const unchanged =
    events.length === voice.events.length && events.every((event, i) => event === voice.events[i])
  return unchanged ? voice : { events }
}

/** Normaliza las voces de un pentagrama y quita la voz 2 si solo tiene silencios. */
export function normalizeStaff(
  staff: StaffMeasure,
  context: NormalizeContext,
  newId: () => Id
): StaffMeasure {
  const [first, second] = staff.voices
  const one = normalizeVoice(first, context, newId)
  if (!second) return one === first ? staff : { ...staff, voices: [one] }
  if (second.events.every((event) => event.kind === 'rest')) return { ...staff, voices: [one] }
  const two = normalizeVoice(second, context, newId)
  return one === first && two === second ? staff : { ...staff, voices: [one, two] }
}

/** Quita las ligaduras que no llevan a ninguna nota. */
function dropLooseTies(voice: Voice, following: VoiceEvent | undefined): Voice {
  let changed = false
  const events = voice.events.map((event, index) => {
    if (event.kind === 'rest') return event
    const next = voice.events[index + 1] ?? following
    const isLoose = (midi: number): boolean =>
      next?.kind !== 'chord' || !next.notes.some((other) => other.midi === midi)
    if (!event.notes.some((note) => note.tieToNext && isLoose(note.midi))) return event
    changed = true
    return {
      ...event,
      notes: event.notes.map((note) => {
        if (!note.tieToNext || !isLoose(note.midi)) return note
        const loose = { ...note }
        delete loose.tieToNext
        return loose
      })
    }
  })
  return changed ? { events } : voice
}

function mapStaves(
  measure: Measure,
  change: (staff: StaffMeasure, index: 0 | 1) => StaffMeasure
): Measure {
  const staves: StaffPair = [change(measure.staves[0], 0), change(measure.staves[1], 1)]
  const same = staves[0] === measure.staves[0] && staves[1] === measure.staves[1]
  return same ? measure : { ...measure, staves }
}

/** Normaliza toda la partitura. Los borradores no se tocan: se ajustan al aceptarlos. */
export function normalizeDocument(doc: ScoreDocument, newId: () => Id): ScoreDocument {
  const contexts = measureContexts(doc.measures)
  const filled = doc.measures.map((measure, index) =>
    mapStaves(measure, (staff) => normalizeStaff(staff, contexts[index]!, newId))
  )
  const measures = filled.map((measure, index) =>
    mapStaves(measure, (staff, staffIndex) => {
      const next = filled[index + 1]?.staves[staffIndex].voices
      const [first, second] = staff.voices
      const one = dropLooseTies(first, next?.[0].events[0])
      if (!second) return one === first ? staff : { ...staff, voices: [one] }
      const two = dropLooseTies(second, next?.[1]?.events[0])
      return one === first && two === second ? staff : { ...staff, voices: [one, two] }
    })
  )
  return measures.every((measure, i) => measure === doc.measures[i]) ? doc : { ...doc, measures }
}
