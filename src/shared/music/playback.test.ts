import { expect, it } from 'vitest'
import type { StaffMeasure } from '../domain/score'
import { chord, measure, note, rest, score, voice } from '../domain/testScore'
import { toPlaybackNotes } from './playback'

const brief = (doc: Parameters<typeof toPlaybackNotes>[0]): string[] =>
  toPlaybackNotes(doc).map(
    ({ midi, start, duration, staff }) =>
      `${midi} ${start.n}/${start.d} +${duration.n}/${duration.d} m${staff}`
  )

it('coloca las notas de las dos manos en orden', () => {
  const first = measure(voice(chord(2, note(64), note(60)), chord(2, note(62))))
  first.staves[1].voices = [voice(rest(2), chord(2, note(60)))]
  expect(brief(score(first, measure(voice(chord(1, note(65))))))).toEqual([
    '60 0/1 +1/2 m0',
    '64 0/1 +1/2 m0',
    '62 1/2 +1/2 m0',
    '60 1/2 +1/2 m1',
    '65 1/1 +1/1 m0'
  ])
})

it('une las ligaduras, también por encima de varias barras', () => {
  const tied = { tieToNext: true }
  const doc = score(
    measure(voice(rest(2), chord(2, note(60, tied), note(64)))),
    measure(voice(chord(1, note(60, tied)))),
    measure(voice(chord(2, note(60)), chord(2, note(60))))
  )
  expect(brief(doc)).toEqual(['60 1/2 +2/1 m0', '64 1/2 +1/2 m0', '60 5/2 +1/2 m0'])
  expect(toPlaybackNotes(doc)[0]!.noteIds).toHaveLength(3)
})

it('funde los unísonos entre voces con la duración mayor y la velocidad mayor', () => {
  const first = measure(voice(rest(1)))
  const right: StaffMeasure['voices'] = [
    voice(chord(4, note(60, { velocity: 90 })), rest(4), rest(2)),
    voice(chord(2, note(60, { velocity: 60 })), rest(2))
  ]
  first.staves[0].voices = right
  const doc = score(first)
  expect(toPlaybackNotes(doc)).toEqual([
    expect.objectContaining({ midi: 60, duration: { n: 1, d: 2 }, velocity: 90 })
  ])
  // En manos distintas suenan las dos.
  first.staves[0].voices = [right[0]]
  first.staves[1].voices = [right[1]]
  expect(toPlaybackNotes(score(first))).toHaveLength(2)
})

it('tras una anacrusa, el compás 1 empieza donde ella acaba', () => {
  const pickup = measure(voice(chord(8, note(60))), { pickup: { n: 1, d: 8 } })
  pickup.staves[1].voices = [voice(rest(8))]
  expect(brief(score(pickup, measure(voice(chord(1, note(62))))))).toEqual([
    '60 0/1 +1/8 m0',
    '62 1/8 +1/1 m0'
  ])
})
