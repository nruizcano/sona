import { describe, expect, it } from 'vitest'
import { createEmptyScore, measureRestValues } from './createScore'
import { fraction, sum } from './fraction'
import { durationOf, timeSignatureDuration, type ScoreDocument, type TimeSignature } from './score'
import { parseScoreDocument } from './scoreSchema'
import { BEAT_TYPES, MAX_TIME_BEATS } from './songFacts'
import { validateDocument } from './validateDocument'

function empty(time: TimeSignature, measureCount = 2): ScoreDocument {
  let id = 0
  return createEmptyScore({
    key: { tonic: 'A', mode: 'minor' },
    time,
    bpm: 72,
    measureCount,
    newId: () => `id${id++}`
  })
}

describe('createEmptyScore', () => {
  it('crea compases en silencio; solo el primero lleva tonalidad, compás y tempo', () => {
    const doc = empty({ beats: 6, beatType: 8 }, 3)
    expect(doc.measures).toHaveLength(3)
    expect(doc.measures[0]).toMatchObject({
      key: { tonic: 'A', mode: 'minor' },
      time: { beats: 6, beatType: 8 },
      tempo: { bpm: 72, beatUnit: { base: 4, dots: 1 } }
    })
    expect(Object.keys(doc.measures[1]!)).toEqual(['id', 'staves'])
    expect(doc.measures[1]!.staves[0].voices).toEqual([
      { events: [{ kind: 'rest', id: expect.any(String) as string, value: { base: 2, dots: 1 } }] }
    ])
    expect(doc.drafts).toEqual([])
  })

  it('en todos los compases posibles sale una partitura correcta', () => {
    for (const beatType of BEAT_TYPES) {
      for (let beats = 1; beats <= MAX_TIME_BEATS; beats++) {
        const doc = empty({ beats, beatType }, 1)
        expect(validateDocument(doc), `${beats}/${beatType}`).toEqual([])
        expect(parseScoreDocument(doc).ok, `${beats}/${beatType}`).toBe(true)
      }
    }
  })

  it('rechaza un número de compases no válido', () => {
    expect(() => empty({ beats: 4, beatType: 4 }, 0)).toThrow(RangeError)
  })
})

describe('measureRestValues', () => {
  it('usa las figuras más largas posibles', () => {
    expect(measureRestValues(timeSignatureDuration({ beats: 5, beatType: 4 }))).toEqual([
      { base: 1, dots: 0 },
      { base: 4, dots: 0 }
    ])
    const seven = measureRestValues(fraction(7, 8))
    expect(sum(seven.map(durationOf))).toEqual(fraction(7, 8))
  })

  it('falla si no hay silencios que lo llenen', () => {
    expect(() => measureRestValues(fraction(1, 12))).toThrow(RangeError)
    expect(() => measureRestValues(fraction(0))).toThrow(RangeError)
  })
})
