import { add, compare, subtract, ZERO, type Fraction } from './fraction'
import { durationOf, measureContexts, type Measure, type Tempo } from './score'

/** Cuándo suena cada punto de la partitura (ADR 0003 D4), con sus cambios de tempo. */
export interface ScoreTimeline {
  /** Segundo en el que empieza cada compás. */
  readonly measureStarts: readonly number[]
  /** Lo que dura la partitura, en segundos. */
  readonly duration: number
  /** Segundo de una posición, en redondas desde el principio (como `PlaybackNote.start`). */
  readonly toSeconds: (position: Fraction) => number
}

const toNumber = ({ n, d }: Fraction): number => n / d

function secondsPerWhole({ bpm, beatUnit }: Tempo): number {
  return 60 / (bpm * toNumber(durationOf(beatUnit)))
}

export function createTimeline(measures: readonly Measure[]): ScoreTimeline {
  let position = ZERO
  let seconds = 0
  const spans = measureContexts(measures).map(({ length, tempo }) => {
    const span = { position, seconds, rate: secondsPerWhole(tempo) }
    position = add(position, length)
    seconds += toNumber(length) * span.rate
    return span
  })
  return {
    measureStarts: spans.map((span) => span.seconds),
    duration: seconds,
    toSeconds: (at) => {
      const span = spans.findLast((candidate) => compare(candidate.position, at) <= 0)
      if (!span) throw new RangeError(`Posición no válida: ${at.n}/${at.d}`)
      return span.seconds + toNumber(subtract(at, span.position)) * span.rate
    }
  }
}
