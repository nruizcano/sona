import { describe, expect, it } from 'vitest'
import {
  beamGroups,
  buildScore,
  findTies,
  parseVoice,
  visibleAccidentals,
  WHOLE
} from './sampleScore'
import { balladSample, caseSamples, compoundSample } from './samples'

const parse = (source: string, prefix = 'v'): ReturnType<typeof parseVoice> =>
  parseVoice(source, prefix, WHOLE)

describe('parseVoice', () => {
  it('lee figuras, puntillos, acordes, silencios y tresillos', () => {
    const voice = parse('c5+eb5~:4. x:8 (c5:8 d5:8 e5:8) r:4')
    expect(voice.map((event) => event.length)).toEqual([720, 240, 160, 160, 160, 480])
    expect(voice[0]?.notes.map((note) => [note.step, note.alter, note.tied])).toEqual([
      ['c', 0, false],
      ['e', -1, true]
    ])
    expect(voice[1]?.hidden).toBe(true)
    expect(voice.map((event) => event.triplet)).toEqual([null, null, 0, 0, 0, null])
  })

  it('rechaza una voz que no llena el compás', () => {
    expect(() => parse('c5:4')).toThrow('dura 480')
  })
})

describe('visibleAccidentals', () => {
  it('comparte el estado entre voces y no repite la alteración', () => {
    const shown = visibleAccidentals(
      [parse('f#5:4 f#5:4 f5:2', 'a'), parse('r:4 f#5:4 f#4:2', 'b')],
      'C',
      new Set()
    )
    expect([...shown]).toEqual([
      ['a-e0-n0', '#'],
      ['a-e2-n0', 'n'],
      ['b-e2-n0', '#']
    ])
  })

  it('no marca lo que ya está en la armadura ni la continuación de una ligadura', () => {
    const voice = parse('bb4:2 b4:2')
    expect([...visibleAccidentals([voice], 'Eb', new Set())]).toEqual([['v-e1-n0', 'n']])
    expect(visibleAccidentals([voice], 'Eb', new Set(['v-e1-n0'])).size).toBe(0)
  })
})

describe('findTies', () => {
  it('une solo la nota ligada del acorde, también entre compases', () => {
    const header = { key: 'C', beats: 4, beatValue: 4, bpm: 90 }
    const { measures } = buildScore(header, [
      { right: ['c5+e5~:1'], left: ['R'] },
      { right: ['c5+e5:1'], left: ['R'] }
    ])
    expect(findTies(measures)).toEqual([{ from: 'm1-right-v1-e0-n1', to: 'm2-right-v1-e0-n1' }])
  })
})

describe('beamGroups', () => {
  it('agrupa cuatro corcheas por mitad y, con semicorcheas, por pulso', () => {
    expect(beamGroups(parse('c5:8 c5:8 c5:8 c5:8 c5:16 c5:16 c5:8 c5:8 c5:8'), 4, 4)).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6],
      [7, 8]
    ])
  })

  it('corta en los silencios y agrupa el 6/8 de tres en tres', () => {
    expect(beamGroups(parse('c5:8 r:8 c5:8 c5:8 c5:2'), 4, 4)).toEqual([[2, 3]])
    const compound = parseVoice('c5:8 c5:8 c5:8 c5:8 c5:8 c5:8', 'v', 1440)
    expect(beamGroups(compound, 6, 8)).toEqual([
      [0, 1, 2],
      [3, 4, 5]
    ])
  })
})

describe('muestras', () => {
  it('no repiten ids de nota', () => {
    for (const score of [balladSample, compoundSample, ...Object.values(caseSamples)]) {
      const ids = score.measures.flatMap((measure) =>
        [...measure.right, ...measure.left].flat().flatMap((event) => event.notes.map((n) => n.id))
      )
      expect(new Set(ids).size).toBe(ids.length)
    }
  })
})
