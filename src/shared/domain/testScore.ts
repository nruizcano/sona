import type {
  ChordEvent,
  Draft,
  Measure,
  Note,
  NoteValue,
  RestEvent,
  ScoreDocument,
  Voice
} from './score'

/** Constructores breves de partituras para los tests. */

let nextId = 0
const newId = (): string => `t${nextId++}`

/** Do4 (60) y las demás notas naturales de esa octava. */
export function note(midi: 60 | 62 | 64 | 65 | 67, extra: Partial<Note> = {}): Note {
  const step = ({ 60: 'C', 62: 'D', 64: 'E', 65: 'F', 67: 'G' } as const)[midi]
  return { id: newId(), midi, spelling: { step, alter: 0, octave: 4 }, ...extra }
}

export function chord(base: NoteValue['base'], ...notes: Note[]): ChordEvent {
  return { kind: 'chord', id: newId(), value: { base, dots: 0 }, notes }
}

export function rest(base: NoteValue['base']): RestEvent {
  return { kind: 'rest', id: newId(), value: { base, dots: 0 } }
}

export function voice(...events: Voice['events']): Voice {
  return { events }
}

/** Compás con la mano izquierda en silencio (4/4). */
export function measure(right: Voice, extra: Partial<Measure> = {}): Measure {
  return { id: newId(), staves: [{ voices: [right] }, { voices: [voice(rest(1))] }], ...extra }
}

/** Partitura en do mayor, 4/4 y negra = 100. */
export function score(...measures: Measure[]): ScoreDocument {
  const [first, ...others] = measures
  return {
    schemaVersion: 1,
    measures: first
      ? [
          {
            key: { tonic: 'C', mode: 'major' },
            time: { beats: 4, beatType: 4 },
            tempo: { bpm: 100, beatUnit: { base: 4, dots: 0 } },
            ...first
          },
          ...others
        ]
      : [],
    drafts: []
  }
}

export function draft(anchorMeasureId: string, ...rights: Voice[]): Draft {
  return {
    id: newId(),
    takeId: 'take',
    label: 'Toma 1',
    anchorMeasureId,
    measureCount: rights.length,
    content: rights.map((right) => ({ staves: measure(right).staves })),
    quantization: {
      tempo: 100,
      timeSignature: { beats: 4, beatType: 4 },
      firstDownbeatMs: 0,
      targetMeasureId: anchorMeasureId,
      grid: '16th',
      followTempo: false,
      swing: false,
      keepGraceNotes: true,
      latencyCompensationMs: 0,
      filterGrazes: true
    },
    createdAt: '2026-12-25T12:00:00.000Z'
  }
}
