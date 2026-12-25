import { describe, expect, it } from 'vitest'
import { createEmptyScore } from './createScore'
import {
  beatUnitOf,
  durationOf,
  measureContexts,
  resolveMeasureContext,
  timeSignatureDuration,
  type NoteValue
} from './score'

describe('durationOf', () => {
  const triplet = { actual: 3, normal: 2, group: 't' }
  it.each<[string, NoteValue, number, number]>([
    ['redonda', { base: 1, dots: 0 }, 1, 1],
    ['negra', { base: 4, dots: 0 }, 1, 4],
    ['negra con puntillo', { base: 4, dots: 1 }, 3, 8],
    ['blanca con dos puntillos', { base: 2, dots: 2 }, 7, 8],
    ['semifusa', { base: 64, dots: 0 }, 1, 64],
    ['corchea de tresillo', { base: 8, dots: 0, tuplet: triplet }, 1, 12],
    ['negra de tresillo', { base: 4, dots: 0, tuplet: triplet }, 1, 6]
  ])('%s', (_, value, n, d) => {
    expect(durationOf(value)).toEqual({ n, d })
  })
})

it('timeSignatureDuration simplifica: 6/8 = 3/4 de redonda', () => {
  expect(timeSignatureDuration({ beats: 6, beatType: 8 })).toEqual({ n: 3, d: 4 })
})

describe('beatUnitOf', () => {
  it('compases simples: la figura del denominador', () => {
    expect(beatUnitOf({ beats: 4, beatType: 4 })).toEqual({ base: 4, dots: 0 })
    expect(beatUnitOf({ beats: 3, beatType: 4 })).toEqual({ base: 4, dots: 0 })
    expect(beatUnitOf({ beats: 2, beatType: 2 })).toEqual({ base: 2, dots: 0 })
    expect(beatUnitOf({ beats: 3, beatType: 8 })).toEqual({ base: 8, dots: 0 })
    expect(beatUnitOf({ beats: 5, beatType: 8 })).toEqual({ base: 8, dots: 0 })
  })

  it('compases compuestos: la figura del doble con puntillo', () => {
    expect(beatUnitOf({ beats: 6, beatType: 8 })).toEqual({ base: 4, dots: 1 })
    expect(beatUnitOf({ beats: 12, beatType: 8 })).toEqual({ base: 4, dots: 1 })
    expect(beatUnitOf({ beats: 9, beatType: 16 })).toEqual({ base: 8, dots: 1 })
    expect(beatUnitOf({ beats: 6, beatType: 4 })).toEqual({ base: 2, dots: 1 })
  })
})

describe('contexto de un compás', () => {
  const score = (): ReturnType<typeof createEmptyScore> => {
    let id = 0
    return createEmptyScore({
      key: { tonic: 'Eb', mode: 'major' },
      time: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 4,
      newId: () => `id${id++}`
    })
  }

  it('hereda cada dato del último compás que lo define', () => {
    const doc = score()
    doc.measures[1]!.time = { beats: 3, beatType: 4 }
    doc.measures[2]!.key = { tonic: 'F', mode: 'major' }
    doc.measures[2]!.staves[1].clef = 'treble'
    expect(resolveMeasureContext(doc, 0).time.beats).toBe(4)
    expect(resolveMeasureContext(doc, 1)).toMatchObject({
      key: { tonic: 'Eb' },
      time: { beats: 3 },
      clefs: ['treble', 'bass'],
      length: { n: 3, d: 4 }
    })
    expect(resolveMeasureContext(doc, 3)).toEqual({
      key: { tonic: 'F', mode: 'major' },
      time: { beats: 3, beatType: 4 },
      tempo: { bpm: 90, beatUnit: { base: 4, dots: 0 } },
      clefs: ['treble', 'treble'],
      length: { n: 3, d: 4 }
    })
  })

  it('la anacrusa solo acorta el primer compás', () => {
    const doc = score()
    doc.measures[0]!.pickup = { n: 1, d: 8 }
    expect(measureContexts(doc.measures).map(({ length }) => length)).toEqual([
      { n: 1, d: 8 },
      { n: 1, d: 1 },
      { n: 1, d: 1 },
      { n: 1, d: 1 }
    ])
  })

  it('falla si el compás no existe o el primero no define todo', () => {
    const doc = score()
    expect(() => resolveMeasureContext(doc, 4)).toThrow(RangeError)
    delete doc.measures[0]!.tempo
    expect(() => resolveMeasureContext(doc, 0)).toThrow('primer compás')
  })
})
