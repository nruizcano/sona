import { expect, it } from 'vitest'
import { createEmptyScore } from './createScore'
import { fraction } from './fraction'
import { createTimeline } from './timeline'

const score = (time: { beats: number; beatType: 4 | 8 }) =>
  createEmptyScore({
    key: { tonic: 'C', mode: 'major' },
    time,
    bpm: 60,
    measureCount: 3,
    newId: () => 'id'
  }).measures

it('pasa posiciones a segundos, con los cambios de tempo', () => {
  const measures = score({ beats: 4, beatType: 4 })
  measures[1]!.tempo = { bpm: 120, beatUnit: { base: 4, dots: 0 } }
  const { measureStarts, duration, toSeconds } = createTimeline(measures)
  expect(measureStarts).toEqual([0, 4, 6])
  expect(duration).toBe(8)
  expect(toSeconds(fraction(1, 4))).toBe(1)
  // La segunda negra del segundo compás, ya al doble de velocidad.
  expect(toSeconds(fraction(5, 4))).toBe(4.5)
  expect(toSeconds(fraction(3))).toBe(8)
})

it('en 6/8 el pulso es la negra con puntillo, y la anacrusa dura lo suyo', () => {
  const measures = score({ beats: 6, beatType: 8 })
  measures[0]!.pickup = fraction(3, 8)
  expect(createTimeline(measures).measureStarts).toEqual([0, 1, 3])
})

it('dice en qué compás y a qué altura está un segundo', () => {
  const measures = score({ beats: 4, beatType: 4 })
  measures[1]!.tempo = { bpm: 120, beatUnit: { base: 4, dots: 0 } }
  const { toPosition } = createTimeline(measures)
  expect(toPosition(1)).toEqual({ measureIndex: 0, offset: 0.25 })
  expect(toPosition(4)).toEqual({ measureIndex: 1, offset: 0 })
  expect(toPosition(4.5)).toEqual({ measureIndex: 1, offset: 0.25 })
  // Fuera de la partitura, su principio y su final.
  expect(toPosition(-1)).toEqual({ measureIndex: 0, offset: 0 })
  expect(toPosition(99)).toEqual({ measureIndex: 2, offset: 1 })
  expect(createTimeline([]).toPosition(1)).toEqual({ measureIndex: 0, offset: 0 })
})
