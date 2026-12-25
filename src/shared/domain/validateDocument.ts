import { midiOf } from '../music/format/pitch'
import { compare, divide, equals, fraction, sum, ZERO, type Fraction } from './fraction'
import {
  measureContexts,
  timeSignatureDuration,
  voiceDuration,
  writtenDurationOf,
  type Id,
  type MeasureContent,
  type ScoreDocument,
  type Voice,
  type VoiceEvent
} from './score'

/** Reglas del modelo (ADR 0002 D2) que no se cumplen. */
export const SCORE_PROBLEM_CODES = [
  /** No hay compases. */
  'no-measures',
  /** El primer compás no define la tonalidad, el compás o el tempo. */
  'missing-context',
  /** Hay anacrusa fuera del primer compás. */
  'pickup-not-first',
  /** La anacrusa no es más corta que el compás. */
  'pickup-length',
  /** La agrupación no suma los tiempos del compás. */
  'grouping',
  /** Una voz no llena su compás o se pasa. */
  'voice-length',
  /** Una nota ligada no tiene su continuación. */
  'tie-target',
  /** Un grupo de valoración especial está incompleto o partido. */
  'tuplet-group',
  /** El nombre de la nota no corresponde a su altura. */
  'spelling',
  /** Dos elementos tienen el mismo identificador. */
  'duplicate-id',
  /** El contenido de un borrador no tiene los compases que dice. */
  'draft-length'
] as const
export type ScoreProblemCode = (typeof SCORE_PROBLEM_CODES)[number]

export interface ScoreProblem {
  code: ScoreProblemCode
  /** Dónde está: `measures[3].staves[0].voices[1]`. */
  path: string
  /** Elemento afectado, si lo hay. */
  id?: Id
}

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(Math.log2(value))
}

/** Un grupo 3:2 está completo si equivale a tres figuras iguales: redondas, blancas, negras… */
function isCompleteGroup(events: readonly VoiceEvent[], actual: number): boolean {
  const unit = divide(sum(events.map((event) => writtenDurationOf(event.value))), fraction(actual))
  return isPowerOfTwo(unit.n) && isPowerOfTwo(unit.d)
}

function checkTuplets(voice: Voice, path: string, problems: ScoreProblem[]): void {
  const closed = new Set<Id>()
  let current: VoiceEvent[] = []
  const close = (): void => {
    const tuplet = current[0]?.value.tuplet
    if (!tuplet) return
    const sameRatio = current.every(
      ({ value }) => value.tuplet?.actual === tuplet.actual && value.tuplet.normal === tuplet.normal
    )
    // Un grupo que reaparece está partido: sus figuras no van seguidas.
    if (closed.has(tuplet.group) || !sameRatio || !isCompleteGroup(current, tuplet.actual)) {
      problems.push({ code: 'tuplet-group', path, id: tuplet.group })
    }
    closed.add(tuplet.group)
    current = []
  }
  for (const event of voice.events) {
    if (event.value.tuplet?.group !== current[0]?.value.tuplet?.group) close()
    if (event.value.tuplet) current.push(event)
  }
  close()
}

/**
 * Reglas del contenido, iguales para la partitura y los borradores. `lengths`
 * es lo que debe durar cada compás; sin él, no se comprueba.
 */
function checkContent(
  content: readonly MeasureContent[],
  path: string,
  problems: ScoreProblem[],
  { lengths, openEnd }: { lengths?: readonly Fraction[]; openEnd: boolean }
): void {
  content.forEach((measure, measureIndex) => {
    measure.staves.forEach((staff, staffIndex) => {
      staff.voices.forEach((voice, voiceIndex) => {
        const voicePath = `${path}[${measureIndex}].staves[${staffIndex}].voices[${voiceIndex}]`
        const length = lengths?.[measureIndex]
        if (length && !equals(voiceDuration(voice), length)) {
          problems.push({ code: 'voice-length', path: voicePath })
        }
        checkTuplets(voice, voicePath, problems)

        const nextMeasure = content[measureIndex + 1]
        const nextVoice = nextMeasure?.staves[staffIndex]?.voices[voiceIndex]
        voice.events.forEach((event, eventIndex) => {
          if (event.kind === 'rest') return
          const isLast = eventIndex === voice.events.length - 1
          const next = isLast ? nextVoice?.events[0] : voice.events[eventIndex + 1]
          // En un borrador, lo último puede ligarse con el compás que va detrás.
          const unknown = isLast && !nextMeasure && openEnd
          for (const note of event.notes) {
            if (midiOf(note.spelling) !== note.midi) {
              problems.push({ code: 'spelling', path: voicePath, id: note.id })
            }
            if (!note.tieToNext || unknown) continue
            const target =
              next?.kind === 'chord' && next.notes.some((other) => other.midi === note.midi)
            if (!target) problems.push({ code: 'tie-target', path: voicePath, id: note.id })
          }
        })
      })
    })
  })
}

function checkAttributes(doc: ScoreDocument, problems: ScoreProblem[]): void {
  const [first] = doc.measures
  if (!first) {
    problems.push({ code: 'no-measures', path: 'measures' })
    return
  }
  if (!first.key || !first.time || !first.tempo) {
    problems.push({ code: 'missing-context', path: 'measures[0]', id: first.id })
  }
  doc.measures.forEach((measure, index) => {
    const at = { path: `measures[${index}]`, id: measure.id }
    const { pickup, time } = measure
    if (pickup && index > 0) problems.push({ code: 'pickup-not-first', ...at })
    if (pickup && index === 0 && time) {
      const fits = compare(pickup, ZERO) > 0 && compare(pickup, timeSignatureDuration(time)) < 0
      if (!fits) problems.push({ code: 'pickup-length', ...at })
    }
    if (time?.grouping && time.grouping.reduce((a, b) => a + b, 0) !== time.beats) {
      problems.push({ code: 'grouping', ...at })
    }
  })
}

function checkIds(doc: ScoreDocument, problems: ScoreProblem[]): void {
  const seen = new Set<Id>()
  const see = (id: Id, path: string): void => {
    if (seen.has(id)) problems.push({ code: 'duplicate-id', path, id })
    seen.add(id)
  }
  const seeContent = (measure: MeasureContent, path: string): void => {
    for (const voice of measure.staves.flatMap((staff) => staff.voices)) {
      for (const event of voice.events) {
        see(event.id, path)
        if (event.kind === 'chord') for (const note of event.notes) see(note.id, path)
      }
    }
  }
  doc.measures.forEach((measure, index) => {
    see(measure.id, `measures[${index}]`)
    seeContent(measure, `measures[${index}]`)
  })
  doc.drafts.forEach((draft, index) => {
    see(draft.id, `drafts[${index}]`)
    for (const measure of draft.content) seeContent(measure, `drafts[${index}]`)
  })
}

/**
 * Comprueba las reglas musicales del documento y devuelve lo que no se cumple
 * (vacío = correcto). La forma ya la ha comprobado `parseScoreDocument`.
 *
 * De un borrador no se mira si llena sus compases: el compás de la partitura
 * puede haber cambiado desde que se grabó. Eso se resuelve al aceptarlo.
 */
export function validateDocument(doc: ScoreDocument): ScoreProblem[] {
  const problems: ScoreProblem[] = []
  checkAttributes(doc, problems)
  const hasContext = !problems.some(({ code }) =>
    (['no-measures', 'missing-context'] as ScoreProblemCode[]).includes(code)
  )
  checkContent(doc.measures, 'measures', problems, {
    ...(hasContext ? { lengths: measureContexts(doc.measures).map(({ length }) => length) } : {}),
    openEnd: false
  })
  doc.drafts.forEach((draft, index) => {
    if (draft.content.length !== draft.measureCount) {
      problems.push({ code: 'draft-length', path: `drafts[${index}]`, id: draft.id })
    }
    checkContent(draft.content, `drafts[${index}].content`, problems, { openEnd: true })
  })
  checkIds(doc, problems)
  return problems
}
