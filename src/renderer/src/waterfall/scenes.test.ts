import { describe, expect, it } from 'vitest'
import { balladSample } from '../dev/score/samples'
import { createLiveNotes, liveScene, pausedScene, playingScene, scoreNotes } from './scenes'
import { soundingKeys, VISIBLE_SECONDS } from './stage'

const on = (note: number) => ({ type: 'noteOn', note, velocity: 80 }) as const
const off = (note: number) => ({ type: 'noteOff', note }) as const

describe('lo que se toca (SONA-67)', () => {
  it('la nota dura lo que se mantiene la tecla, y su tecla se ilumina sin mano', () => {
    const live = createLiveNotes()
    live.handle(on(60), 1)
    expect(live.notes()).toEqual([{ midi: 60, hand: 'none', start: 1, end: null, velocity: 80 }])
    expect(live.keys()).toEqual(new Map([[60, 'none']]))

    live.handle(on(64), 1.5)
    live.handle(off(60), 2)
    expect(live.notes()[0]).toMatchObject({ midi: 60, start: 1, end: 2 })
    expect([...live.keys().keys()]).toEqual([64])
  })

  it('una nota repetida sin soltar cierra la anterior; soltar todo las cierra todas', () => {
    const live = createLiveNotes()
    live.handle(on(60), 1)
    live.handle(on(60), 2)
    live.handle(on(62), 2)
    expect(live.notes().map(({ end }) => end)).toEqual([2, null, null])
    live.release(3)
    expect(live.notes().map(({ end }) => end)).toEqual([2, 3, 3])
    expect(live.keys().size).toBe(0)
  })

  it('el pedal mantiene lo que se suelta con él pisado, hasta levantarlo o repetir la nota', () => {
    const live = createLiveNotes()
    live.handle(on(55), 0)
    live.handle(off(55), 1)
    live.handle({ type: 'sustain', down: true }, 1)
    live.handle(on(60), 1)
    live.handle(on(64), 1)
    live.handle(off(60), 2)
    live.handle(off(64), 2)
    expect([...live.sustained()]).toEqual([60, 64])
    live.handle(on(60), 3)
    expect([...live.sustained()]).toEqual([64])
    live.handle({ type: 'sustain', down: false }, 4)
    expect(live.sustained().size).toBe(0)
  })

  it('el dibujo se mueve hasta que la última nota sale, y lo que ya no se ve se olvida', () => {
    const live = createLiveNotes()
    const scene = liveScene(live)
    expect(scene.moving(0)).toBe(false)
    live.handle(on(60), 1)
    expect(scene.moving(100)).toBe(true)
    live.handle(off(60), 100)
    expect(scene.moving(101)).toBe(true)
    expect(scene.moving(100 + VISIBLE_SECONDS)).toBe(false)
    live.handle(on(62), 200)
    expect(live.notes().map(({ midi }) => midi)).toEqual([62])
  })
})

describe('las notas de la partitura (SONA-67)', () => {
  it('cada una va en segundos y con la mano de su pentagrama', () => {
    const { notes, measureStarts } = scoreNotes(balladSample)
    expect(new Set(notes.map(({ hand }) => hand))).toEqual(new Set(['right', 'left']))
    expect(notes.every(({ start, end }) => end !== null && end > start)).toBe(true)
    expect(measureStarts.get(balladSample.measures[0]!.id)).toBe(0)
    expect([...measureStarts.values()]).toEqual([...measureStarts.values()].sort((a, b) => a - b))
  })

  it('en pausa caen desde el compás elegido y se iluminan las teclas que se tocan', () => {
    const live = createLiveNotes()
    live.handle(on(60), 5)
    const { notes } = scoreNotes(balladSample)
    const scene = pausedScene(notes, 3, live)
    expect(scene.frame(9)).toMatchObject({ direction: 'down', time: 3, notes })
    expect([...scene.frame(9).keys.keys()]).toEqual([60])
    expect(scene.moving(9)).toBe(false)
  })

  it('una tecla suena desde que empieza la nota hasta justo antes de su final', () => {
    const notes = [{ midi: 60, hand: 'left', start: 1, end: 2 }] as const
    expect(soundingKeys(notes, 0.9).size).toBe(0)
    expect(soundingKeys(notes, 1).get(60)).toBe('left')
    expect(soundingKeys(notes, 2).size).toBe(0)
  })
})

it('en marcha caen las dos manos, pero solo se ilumina la que suena (SONA-68)', () => {
  const live = createLiveNotes()
  live.handle(on(72), 0)
  const notes = [
    { midi: 60, hand: 'left', start: 1, end: 2 },
    { midi: 64, hand: 'right', start: 1, end: 3 }
  ] as const
  let time = 0
  const scene = playingScene(
    notes,
    { position: () => time, sounds: ({ hand }) => hand === 'right' },
    live
  )
  expect(scene.frame(0)).toMatchObject({ direction: 'down', time: 0, notes })
  expect([...scene.frame(0).keys]).toEqual([[72, 'none']])
  time = 1.5
  expect([...scene.frame(0).keys]).toEqual([
    [72, 'none'],
    [64, 'right']
  ])
  expect(scene.moving(0)).toBe(true)
})
