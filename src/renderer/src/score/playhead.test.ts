import { expect, it } from 'vitest'
import { balladSample } from '../dev/score/samples'
import type { SystemGeometry } from './hitTest'
import { eventOnsets, playheadX } from './playhead'

const note = (eventId: string, x: number, measureId = 'm1') => ({
  noteId: `${eventId}-${x}`,
  eventId,
  measureId,
  x,
  y: 0,
  width: 12,
  height: 10
})
const geometry: Pick<SystemGeometry, 'notes' | 'measures'> = {
  measures: [
    { measureId: 'm1', x: 0, width: 200, startX: 60 },
    { measureId: 'm2', x: 200, width: 100, startX: 210 }
  ],
  notes: [note('a', 70), note('b', 78), note('c', 120), note('z', 220, 'm2')]
}
const onsets = new Map([
  ['a', 0.25],
  ['b', 0.25],
  ['c', 0.5],
  ['z', 0]
])

it('señala la última nota que ha empezado y salta a la siguiente', () => {
  const at = (offset: number): number | null => playheadX(geometry, onsets, 'm1', offset)
  // Con un silencio al principio, espera donde empiezan las notas.
  expect(at(0)).toBe(55)
  expect(at(0.25)).toBe(65)
  expect(at(0.49)).toBe(65)
  expect(at(0.49999)).toBe(115)
  expect(at(0.9)).toBe(115)
  expect(playheadX(geometry, onsets, 'otro', 0)).toBeNull()
})

it('sabe cuándo empieza cada evento de las cuatro voces', () => {
  const { staves } = balladSample.measures[0]!
  const all = eventOnsets(staves)
  const right = staves[0].voices[0].events
  // sol negra con puntillo, fa corchea, mi negra, re negra.
  expect(right.map(({ id }) => all.get(id))).toEqual([0, 0.375, 0.5, 0.75])
  expect(all.size).toBe(
    staves.flatMap(({ voices }) => voices.flatMap((voice) => voice?.events ?? [])).length
  )
})
