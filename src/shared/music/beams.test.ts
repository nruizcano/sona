import { describe, expect, it } from 'vitest'
import type { NoteValue, TimeSignature, Voice, VoiceEvent } from '../domain/score'
import { chord, note, rest, voice } from '../domain/testScore'
import { beamGroups } from './beams'

/** `8 8. 16 r4` → voz. */
function parse(text: string): Voice {
  return voice(
    ...text.split(' ').map((token): VoiceEvent => {
      const base = Number(/\d+/.exec(token)![0]) as NoteValue['base']
      const event = token.startsWith('r') ? rest(base) : chord(base, note(60))
      return { ...event, value: { base, dots: token.endsWith('.') ? 1 : 0 } }
    })
  )
}

describe('beamGroups', () => {
  it.each<[string, string, TimeSignature, number[][]]>([
    [
      '4/4: cuatro corcheas por mitad, nunca cruzando',
      '8 8 8 8 8 8 8 8',
      { beats: 4, beatType: 4 },
      [
        [0, 1, 2, 3],
        [4, 5, 6, 7]
      ]
    ],
    [
      '4/4: por pulso si hay figuras menores',
      '8 8 16 16 8 2',
      { beats: 4, beatType: 4 },
      [
        [0, 1],
        [2, 3, 4]
      ]
    ],
    [
      '4/4: los tiempos 2 y 3 no se unen',
      '4 8 8 8 8 4',
      { beats: 4, beatType: 4 },
      [
        [1, 2],
        [3, 4]
      ]
    ],
    ['los silencios cortan', '8 r8 8 8 2', { beats: 4, beatType: 4 }, [[2, 3]]],
    [
      '3/4: por pulso',
      '8 8 8 8 4',
      { beats: 3, beatType: 4 },
      [
        [0, 1],
        [2, 3]
      ]
    ],
    [
      '6/8: por negra con puntillo',
      '8 8 8 8. 16 8',
      { beats: 6, beatType: 8 },
      [
        [0, 1, 2],
        [3, 4, 5]
      ]
    ],
    ['3/8: todo el compás', '8 8 8', { beats: 3, beatType: 8 }, [[0, 1, 2]]],
    [
      '7/8: 2+2+3',
      '8 8 8 8 8 8 8',
      { beats: 7, beatType: 8 },
      [
        [0, 1],
        [2, 3],
        [4, 5, 6]
      ]
    ],
    [
      '7/8 con otra agrupación',
      '8 8 8 8 8 8 8',
      { beats: 7, beatType: 8, grouping: [3, 2, 2] },
      [
        [0, 1, 2],
        [3, 4],
        [5, 6]
      ]
    ],
    ['anacrusa de tres corcheas en 4/4', '8 8 8', { beats: 4, beatType: 4 }, [[1, 2]]],
    ['negras y corcheas sueltas: ninguna', '4 8 r8 2', { beats: 4, beatType: 4 }, []]
  ])('%s', (_, text, time, expected) => {
    expect(beamGroups(parse(text), time)).toEqual(expected)
  })

  it('un tresillo va junto y separado de lo siguiente', () => {
    const events = parse('8 8 8 8 8 2').events.map((event, index) =>
      index < 3
        ? { ...event, value: { ...event.value, tuplet: { actual: 3, normal: 2, group: 'g' } } }
        : event
    )
    expect(beamGroups({ events }, { beats: 4, beatType: 4 })).toEqual([
      [0, 1, 2],
      [3, 4]
    ])
  })
})
