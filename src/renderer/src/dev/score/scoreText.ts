import { emptyVoice } from '@shared/domain/createScore'
import {
  NOTE_BASES,
  resolveMeasureContext,
  type Measure,
  type Note,
  type NoteBase,
  type NoteValue,
  type ScoreDocument,
  type StaffMeasure,
  type Voice,
  type VoiceEvent
} from '@shared/domain/score'
import { STEPS, type Alter } from '@shared/music/format/types'
import { midiOf } from '@shared/music/format/pitch'

/**
 * Partituras escritas a mano en texto, para la página de muestra y los tests. Los
 * identificadores salen de la posición: `m1-right-v1-e0-n0`.
 */

/** Un compás: una cadena por voz, y los atributos que cambien en él. */
export interface MeasureSource extends Pick<Measure, 'key' | 'time' | 'tempo' | 'pickup'> {
  right: string[]
  left: string[]
}

const ALTERS: Record<string, Alter> = { '': 0, '#': 1, '##': 2, b: -1, bb: -2 }

function parseNote(text: string, id: string): Note {
  const parts = /^([a-g])(##|#|bb|b)?(\d)(~?)$/.exec(text)
  if (!parts) throw new Error(`Nota no válida: ${text}`)
  const [, letter = '', sign = '', octave, tie] = parts
  const step = STEPS.find((candidate) => candidate === letter.toUpperCase())!
  const spelling = { step, alter: ALTERS[sign]!, octave: Number(octave) }
  return { id, midi: midiOf(spelling), spelling, ...(tie ? { tieToNext: true } : {}) }
}

/**
 * Lee una voz. Cada evento es `alturas:figura`, separados por espacios: `c5:4`
 * negra, `eb5+g5:8.` acorde con puntillo, `g4~:2` ligada a la siguiente (la
 * ligadura es de cada nota), `r:4` silencio, `x:4` silencio oculto y
 * `(c5:8 d5:8 e5:8)` tresillo.
 */
export function parseVoice(source: string, idPrefix: string): Voice {
  let group = 0
  let inTriplet = false
  const events = source.split(' ').map((raw, index): VoiceEvent => {
    const id = `${idPrefix}-e${index}`
    if (raw.startsWith('(')) {
      inTriplet = true
      group++
    }
    const match = /^(.+):(\d+)(\.{0,2})$/.exec(raw.replace(/[()]/g, ''))
    const base = Number(match?.[2]) as NoteBase
    if (!match || !NOTE_BASES.includes(base)) throw new Error(`Evento no válido: ${raw}`)
    const pitches = match[1]!
    const value: NoteValue = {
      base,
      dots: match[3]!.length as NoteValue['dots'],
      ...(inTriplet ? { tuplet: { actual: 3, normal: 2, group: `${idPrefix}-t${group}` } } : {})
    }
    if (raw.endsWith(')')) inTriplet = false
    if (pitches === 'r') return { kind: 'rest', id, value }
    if (pitches === 'x') return { kind: 'rest', id, value, hidden: true }
    const notes = pitches.split('+').map((pitch, n) => parseNote(pitch, `${id}-n${n}`))
    return { kind: 'chord', id, value, notes }
  })
  return { events }
}

/** Monta la partitura. `R` como voz entera es un compás en silencio. */
export function parseScore(sources: readonly MeasureSource[]): ScoreDocument {
  const doc: ScoreDocument = { schemaVersion: 1, measures: [], drafts: [] }
  sources.forEach(({ right, left, ...attributes }, index) => {
    const id = `m${index + 1}`
    doc.measures.push({
      ...attributes,
      id,
      staves: [{ voices: [{ events: [] }] }, { voices: [{ events: [] }] }]
    })
    const { length } = resolveMeasureContext(doc, index)
    const staff = (texts: string[], name: string): StaffMeasure => ({
      voices: texts.map((text, voice) => {
        const prefix = `${id}-${name}-v${voice + 1}`
        let rests = 0
        return text === 'R'
          ? emptyVoice(length, () => `${prefix}-e${rests++}`)
          : parseVoice(text, prefix)
      }) as StaffMeasure['voices']
    })
    doc.measures[index]!.staves = [staff(right, 'right'), staff(left, 'left')]
  })
  return doc
}
