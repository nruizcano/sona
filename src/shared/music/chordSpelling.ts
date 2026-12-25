import { noteFromFifths, pitchClassOfFifths, scaleNameOf, type SpellingKey } from './spelling'

/**
 * Nombres de las notas de un acorde (`docs/musica/ortografia.md` §3, regla 2). Con
 * plantillas propias en quintas, no con `Chord.detect` de Tonal: dan el nombre
 * exacto de cada nota, también la ♯9 escrita como tercera menor.
 */

/** Quintas de cada intervalo sobre la fundamental. */
const FIFTHS = {
  root: 0,
  b9: -5,
  ninth: 2,
  minorThird: -3,
  majorThird: 4,
  fourth: -1,
  flatFifth: -6,
  fifth: 1,
  sharpFifth: 8,
  sixth: 3,
  dim7: -9,
  seventh: -2,
  majorSeventh: 5
} as const
type Interval = keyof typeof FIFTHS

/** Por orden de preferencia cuando varios encajan. Las tríadas van en cualquier inversión. */
const TEMPLATES: readonly (readonly Interval[])[] = [
  ['majorThird', 'fifth'],
  ['minorThird', 'fifth'],
  ['minorThird', 'flatFifth'],
  ['majorThird', 'sharpFifth'],
  ['majorThird', 'fifth', 'seventh'],
  ['majorThird', 'fifth', 'majorSeventh'],
  ['minorThird', 'fifth', 'seventh'],
  ['minorThird', 'flatFifth', 'seventh'],
  ['minorThird', 'flatFifth', 'dim7'],
  ['minorThird', 'fifth', 'majorSeventh'],
  ['majorThird', 'sharpFifth', 'seventh'],
  ['majorThird', 'flatFifth', 'seventh'],
  // Sin quinta.
  ['majorThird', 'seventh'],
  ['majorThird', 'majorSeventh'],
  ['minorThird', 'seventh'],
  // Con novena; la ♯9 se escribe como tercera menor.
  ['majorThird', 'fifth', 'seventh', 'ninth'],
  ['majorThird', 'fifth', 'seventh', 'b9'],
  ['majorThird', 'fifth', 'seventh', 'minorThird'],
  ['majorThird', 'seventh', 'ninth'],
  ['majorThird', 'seventh', 'b9'],
  ['majorThird', 'seventh', 'minorThird'],
  ['majorThird', 'fifth', 'majorSeventh', 'ninth'],
  ['minorThird', 'fifth', 'seventh', 'ninth'],
  ['majorThird', 'fifth', 'ninth'],
  ['minorThird', 'fifth', 'ninth'],
  ['minorThird', 'fifth', 'sixth'],
  // Suspendidos.
  ['fourth', 'fifth', 'seventh'],
  ['fourth', 'fifth'],
  ['ninth', 'fifth']
]

const pitchClass = (midi: number): number => ((midi % 12) + 12) % 12

interface DetectedChord {
  root: number
  intervals: readonly Interval[]
}

/** Acorde que forman justo esas notas. Si hay varios, mejor con la fundamental en el bajo. */
function detectChord(midis: readonly number[]): DetectedChord | null {
  const classes = new Set(midis.map(pitchClass))
  if (classes.size < 3) return null
  const bass = pitchClass(Math.min(...midis))
  const roots = [bass, ...[...classes].filter((pc) => pc !== bass).sort((a, b) => a - b)]
  let best: (DetectedChord & { rank: number }) | null = null
  for (const root of roots) {
    const rank = TEMPLATES.findIndex(
      (template) =>
        template.length === classes.size - 1 &&
        template.every((name) => classes.has((root + pitchClassOfFifths(FIFTHS[name])) % 12))
    )
    if (rank === -1) continue
    if (root === bass) return { root, intervals: TEMPLATES[rank]! }
    if (!best || rank < best.rank) best = { root, intervals: TEMPLATES[rank]!, rank }
  }
  return best
}

/** Fundamental del acorde como clase de altura (do = 0), o `null` si no se reconoce. */
export function chordRoot(midis: readonly number[]): number | null {
  return detectChord(midis)?.root ?? null
}

/** Alteraciones que hay que escribir sobre la armadura para esa nota: 0, 1 o 2. */
function accidentalCost(fifths: number, { signature }: SpellingKey): number {
  return Math.abs(Math.floor((fifths - (signature - 1)) / 7))
}

function chooseRoot({ root, intervals }: DetectedChord, key: SpellingKey): number {
  const names: number[] = []
  for (let fifths = -15; fifths <= 19; fifths++) {
    const plain = Math.abs(noteFromFifths(fifths).alter) <= 1
    if (plain && pitchClassOfFifths(fifths) === root) names.push(fifths)
  }
  const inSignature = names.find((fifths) => accidentalCost(fifths, key) === 0)
  if (inSignature !== undefined) return inSignature
  const cost = (name: number): number =>
    [0, ...intervals.map((interval) => FIFTHS[interval])].reduce(
      (total, offset) => total + accidentalCost(name + offset, key),
      0
    )
  const distance = (name: number): number => Math.abs(name - key.tonic)
  // A igualdad, el sostenido.
  return names.sort((a, b) => cost(a) - cost(b) || distance(a) - distance(b) || b - a)[0]!
}

/**
 * Nombre de cada nota del acorde, en quintas y por clase de altura, o `null` si no
 * se reconoce. `resolution` es la fundamental a la que va: una séptima disminuida
 * se escribe desde su sensible.
 */
export function spellChord(
  midis: readonly number[],
  key: SpellingKey,
  resolution?: number
): Map<number, number> | null {
  const chord = detectChord(midis)
  if (!chord) return null
  let root: number | undefined
  if (chord.intervals.includes('dim7') && resolution !== undefined) {
    const leadingTone = (resolution + 11) % 12
    const target = scaleNameOf(resolution, key)
    if (target !== null && midis.some((midi) => pitchClass(midi) === leadingTone)) root = target + 5
  }
  root ??= chooseRoot(chord, key)
  const offsets = [0, ...chord.intervals.map((interval) => FIFTHS[interval])]
  return new Map(offsets.map((offset) => [pitchClassOfFifths(root + offset), root + offset]))
}
