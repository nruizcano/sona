import { expect, it } from 'vitest'
import type { StaffPair } from '@shared/domain/score'
import { parseScore } from '../dev/score/scoreText'
import { tiesOf } from './ties'

function staves(...right: string[]): StaffPair[] {
  return parseScore(
    right.map((source, index) => ({
      ...(index === 0
        ? {
            key: { tonic: 'C', mode: 'major' as const },
            time: { beats: 4, beatType: 4 as const },
            tempo: { bpm: 90, beatUnit: { base: 4 as const, dots: 0 as const } }
          }
        : {}),
      right: [source],
      left: ['R']
    }))
  ).measures.map((measure) => measure.staves)
}

it('une solo la nota ligada del acorde, también entre compases', () => {
  expect(tiesOf(staves('c5+e5~:1', 'c5+e5:1'), undefined, false)).toEqual([
    { from: 'm1-right-v1-e0-n1', to: 'm2-right-v1-e0-n1' }
  ])
})

it('si cruza el final de línea, sale media en cada sistema', () => {
  const [first, second] = staves('c5~:1', 'c5:1')
  expect(tiesOf([first!], undefined, true)).toEqual([{ from: 'm1-right-v1-e0-n0', to: null }])
  expect(tiesOf([second!], first, false)).toEqual([{ from: null, to: 'm2-right-v1-e0-n0' }])
})

it('no liga con otra altura ni con un silencio', () => {
  expect(tiesOf(staves('c5~:2 d5~:4 r:4'), undefined, false)).toEqual([])
})
