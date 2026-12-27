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
  /** Lo contrario: qué suena en ese segundo. Fuera de la partitura, su principio o su final. */
  readonly toPosition: (seconds: number) => TimelinePosition
}

/** Un punto de la partitura visto desde el reloj: por eso no es una fracción exacta. */
export interface TimelinePosition {
  readonly measureIndex: number
  /** Redondas desde el principio del compás. */
  readonly offset: number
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
    },
    toPosition: (at) => {
      const measureIndex = Math.max(
        0,
        spans.findLastIndex((span) => span.seconds <= at)
      )
      const span = spans[measureIndex]
      if (!span) return { measureIndex, offset: 0 }
      const until = Math.max(span.seconds, Math.min(at, seconds))
      return { measureIndex, offset: (until - span.seconds) / span.rate }
    }
  }
}
