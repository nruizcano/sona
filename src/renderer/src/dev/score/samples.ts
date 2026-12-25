import type { ScoreDocument } from '@shared/domain/score'
import { parseScore, type MeasureSource } from './scoreText'

/** Los casos difíciles de la prueba (ADR 0003 D5 y `notacion-mvp.md` §4). */

/** Criterio 1: 8 compases con dos voces en los dos pentagramas. */
const BALLAD: MeasureSource[] = [
  {
    right: ['g5:4. f5:8 eb5:4 d5:4', 'r:8 bb4:8 g4:8 bb4:8 g4:4 ab4:4'],
    left: ['r:4 bb3:4 g3:4 bb3:4', 'eb2:2 eb3:2']
  },
  {
    right: ['c5:4 eb5:8 f5:8 g5~:2', 'ab4:2 bb4:4 c5:4'],
    left: ['c4:4. bb3:8 ab3:2', 'ab2:4 eb3:4 f2:4 c3:4']
  },
  {
    right: ['g5:4 ab5:8. g5:16 f5:4 e5:4', 'eb5:4 c5:4 r:8 ab4:8 g4:4'],
    left: ['ab3:4 c4:4 b3:4 c4:4', 'f2:2 g2:4 c3:4']
  },
  {
    right: ['f5:2 d5:4 bb5~:4', 'ab4:8 c5:8 bb4:8 ab4:8 f4:2'],
    left: ['r:8 d3:8 f3:8 ab3:8 bb3:2', 'bb1:1']
  },
  {
    right: ['bb5:4 ab5:8 g5:8 f5:8 eb5:8 d5:8 bb4~:8', 'd5:2 ab4:2'],
    left: ['g3+bb3:4. ab3:8 bb3~:2', 'eb2:4 bb2:4 ab2:2']
  },
  {
    right: ['bb4:4 c5:16 d5:16 eb5:16 f5:16 g5:4. f#5:8', 'g4:4. ab4:8 bb4:4 a4:4'],
    left: ['bb3:4 a3:4 bb3:4 d4~:4', 'g2:2. f3:4']
  },
  {
    right: ['g5:4 f5:2 d5:4', 'bb4:4 ab4:4 c5:4 bb4:4'],
    left: ['d4:4. c4:8 bb3:4 ab3:4', 'bb2:8 f3:8 bb2:4 bb1:2']
  },
  {
    right: ['eb5:1', 'g4+bb4:2 ab4:4 g4:4'],
    left: ['bb3:2 c4:4 bb3:4', 'eb2:2. eb2:4']
  }
]

type Header = Required<Pick<MeasureSource, 'key' | 'time' | 'tempo'>>
const EB: Header = {
  key: { tonic: 'Eb', mode: 'major' },
  time: { beats: 4, beatType: 4 },
  tempo: { bpm: 72, beatUnit: { base: 4, dots: 0 } }
}
const C: Header = {
  key: { tonic: 'C', mode: 'major' },
  time: { beats: 4, beatType: 4 },
  tempo: { bpm: 90, beatUnit: { base: 4, dots: 0 } }
}

/** El primer compás lleva la tonalidad, el compás y el tempo. */
function build(header: Header, [first, ...others]: readonly MeasureSource[]): ScoreDocument {
  return parseScore([{ ...header, ...first! }, ...others])
}

/** Criterios 2, 6 y 7, un caso por compás. El id es la clave de su texto. */
const CASES = {
  second: [{ right: ['d5:4 e5:4 f5:2', 'c5:4 d5:4 e5:2'], left: ['R'] }],
  unison: [
    { right: ['c5:4 g4:4 b4:8 c5:8 d5:4', 'c5:4 g4:4 b4:4 g4:4'], left: ['R'] },
    { right: ['c5:2 a4:4. b4:8', 'c5:4 g4:4 a4:4 g4:4'], left: ['R'] }
  ],
  rests: [
    { right: ['g5:4 a5:4 g5:8 f5:8 e5:4', 'r:4 c5:4 r:2'], left: ['R'] },
    { right: ['r:4 e5:4 r:8 f5:8 e5:4', 'c4:4 d4:4 e4:2'], left: ['c4:4 r:4 b3:2', 'c3:2 g2:2'] }
  ],
  hiddenRest: [
    { right: ['e5:4 f5:4 g5:2', 'r:4 r:4 c5:2'], left: ['R'] },
    { right: ['e5:4 f5:4 g5:2', 'x:4 x:4 c5:2'], left: ['R'] }
  ],
  sharedRests: [
    { right: ['e5:4 r:4 g5:8 r:8 e5:4', 'c5:4 r:4 b4:8 r:8 c5:4'], left: ['R'] },
    { right: ['R', 'c4:4 e4:4 g4:2'], left: ['R'] }
  ],
  dots: [
    { right: ['g5:4. f5:8 e5:2', 'd5:4. c5:8 b4:2'], left: ['a3:2. g3:4', 'f3:4. e3:8 d3:2'] },
    { right: ['d5:4. e5:8 a4:4. b4:8', 'c5:4. c5:8 a4:4 g4:4'], left: ['R'] }
  ],
  chordTie: [
    { right: ['c5+e5~+g5:2 d5+e5+f5:2'], left: ['c3~+g3~:1'] },
    { right: ['f#5~:2 e5:4 g5~:4', 'c5:2 bb4~:2'], left: ['c3+g3:1'] },
    { right: ['g5:4 f#5:4 e5:2', 'bb4:4 a4:4 g4:2'], left: ['c3:2 g2:2'] }
  ],
  triplet: [
    {
      right: ['(c5:8 e5:8 g5:8) f5:4 (e5:4 d5:4 c5:4)', 'g4:4 a4:8 b4:8 g4:2'],
      left: ['c3:8 g3:8 c4:8 g3:8 c3:2']
    }
  ]
} satisfies Record<string, MeasureSource[]>

export type SampleCaseId = keyof typeof CASES

export const SAMPLE_CASE_IDS = Object.keys(CASES) as SampleCaseId[]

export const balladSample = build(EB, BALLAD)

/** La balada con un borrador en su tercer compás. */
export const DRAFT_ID = 'draft'
export const previewSample: ScoreDocument = {
  ...balladSample,
  drafts: [
    {
      id: DRAFT_ID,
      takeId: 'take',
      label: 'Toma 3',
      anchorMeasureId: 'm3',
      measureCount: 1,
      content: build(EB, [{ right: ['g5:4 ab5:4 f5:2'], left: ['f2+c3:2 g2+b2:2'] }]).measures.map(
        ({ staves }) => ({ staves })
      ),
      quantization: {
        tempo: 72,
        timeSignature: EB.time,
        firstDownbeatMs: 0,
        targetMeasureId: 'm3',
        grid: '16th',
        followTempo: false,
        swing: false,
        keepGraceNotes: true,
        latencyCompensationMs: 0,
        filterGrazes: true
      },
      createdAt: '2026-12-25T12:00:00.000Z'
    }
  ]
}

export const caseSamples = Object.fromEntries(
  SAMPLE_CASE_IDS.map((id) => [id, build(C, CASES[id])])
) as Record<SampleCaseId, ScoreDocument>

/** Anacrusa, 6/8 y cambios de armadura, compás y tempo. */
export const changesSample = build(
  {
    key: { tonic: 'G', mode: 'major' },
    time: { beats: 6, beatType: 8 },
    tempo: { bpm: 60, beatUnit: { base: 4, dots: 1 } }
  },
  [
    { pickup: { n: 1, d: 8 }, right: ['d5:8'], left: ['r:8'] },
    {
      right: ['b4:8 d5:8 g5:8 f#5:4.', 'g4:4. a4:8 b4:8 c5:8'],
      left: ['g2:8 d3:8 b3:8 d3:4.']
    },
    { right: ['d5:2.', 'b4:4 a4:8 g4:4.'], left: ['R'] },
    {
      key: { tonic: 'Bb', mode: 'major' },
      time: { beats: 3, beatType: 4 },
      tempo: { bpm: 96, beatUnit: { base: 4, dots: 0 } },
      right: ['f5:4 eb5:8 d5:8 c5:4'],
      left: ['bb2:2.']
    },
    { right: ['R'], left: ['f2:4 a2:4 c3:4'] },
    {
      time: { beats: 7, beatType: 8 },
      right: ['bb4:8 c5:8 d5:8 eb5:8 f5:8 g5:8 a5:8'],
      left: ['bb2:4 f3:4 bb2:4.']
    },
    { key: { tonic: 'C', mode: 'minor' }, right: ['eb5+g5:4 d5+f5:4 c5+eb5:4.'], left: ['R'] }
  ]
)

/** Notas muy agudas y muy graves: cada sistema reserva el alto que necesita. */
export const extremesSample = build(C, [
  { right: ['c7:8 b6:8 a6:8 g6:8 c7:2'], left: ['c1:2 c1+c2:2'] },
  { right: ['g3:8 a3:8 b3:8 c4:8 g3:2'], left: ['e4:8 f4:8 g4:8 a4:8 c5:2'] }
])

/** La balada repetida hasta `count` compases: para medir tiempos y desplazarse. */
export function longSample(count: number): ScoreDocument {
  return build(
    EB,
    Array.from({ length: count }, (_, index) => BALLAD[index % BALLAD.length]!)
  )
}
