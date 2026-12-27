import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScoreDocument } from '@shared/domain/score'
import { balladSample } from '../dev/score/samples'
import { createFakeEngine } from '../test/audio'
import { scoreNotes } from '../waterfall/scenes'
import { createEditorUiStore } from './editorUiStore'
import { createPlaybackStore } from './playbackStore'

const document: ScoreDocument = balladSample
const ids = document.measures.map(({ id }) => id)
const { notes, measureStarts, duration } = scoreNotes(document)
const second = measureStarts.get(ids[1]!)!

function setup() {
  const fake = createFakeEngine()
  const editorUi = createEditorUiStore()
  editorUi.getState().open('a', ids)
  editorUi.getState().setMode('playback')
  const store = createPlaybackStore({ engine: fake.engine, editorUi })
  return { ...fake, editorUi, store, state: () => store.getState() }
}

let t: ReturnType<typeof setup>
beforeEach(() => {
  t = setup()
})
const cursor = () => t.editorUi.getState().cursorMeasureId

describe('reproducir (H-050)', () => {
  it('toca todas las notas a su tiempo, mueve el cursor y al acabar vuelve al principio', async () => {
    await t.state().play(document)
    expect(t.state().status).toBe('playing')
    t.advance(0.1 + second + 0.1)
    expect(cursor()).toBe(ids[1])
    t.advance(duration)
    const played = t.taken()
    expect(played).toHaveLength(notes.length)
    played.forEach(({ midi, at, duration: length }, index) => {
      const note = notes[index]!
      expect(midi).toBe(note.midi)
      expect(at).toBeCloseTo(100.1 + note.start)
      expect(length).toBeCloseTo(note.end! - note.start)
    })
    expect(t.state().status).toBe('stopped')
    expect(cursor()).toBe(ids[0])
    expect(t.running()).toBe(false)
  })

  it('empieza en el compás del cursor, y Parar calla y lo deja donde iba', async () => {
    t.editorUi.getState().setCursor(ids[1]!)
    await t.state().play(document)
    expect(t.state().seconds()).toBeCloseTo(second)
    expect(t.state().position()).toMatchObject({ measureId: ids[1], offset: 0 })
    expect(t.taken()[0]!.at).toBeCloseTo(100.1)
    t.advance(measureStarts.get(ids[2]!)! - second + 0.2)
    t.state().stop()
    expect(t.engine.silence).toHaveBeenCalled()
    expect(t.state().status).toBe('stopped')
    expect(t.state().position()).toBeNull()
    expect(cursor()).toBe(ids[2])
    t.taken()
    t.advance(5)
    expect(t.taken()).toEqual([])
  })

  it('solo programa lo que está a punto de sonar', async () => {
    await t.state().play(document)
    const count = t.taken().length
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(notes.length / 4)
  })

  it('cambia de tempo sobre la marcha, sin saltar', async () => {
    await t.state().play(document)
    t.advance(1.1)
    expect(t.state().seconds()).toBeCloseTo(1)
    t.taken()
    t.state().setSpeed(50)
    expect(t.state().seconds()).toBeCloseTo(1)
    t.advance(2.1)
    expect(t.state().seconds()).toBeCloseTo(2)
    const next = notes.find(({ start }) => start >= 1)!
    const [played] = t.taken()
    expect(played!.midi).toBe(next.midi)
    expect(played!.at).toBeCloseTo(101.2 + (next.start - 1) * 2)
    expect(played!.duration).toBeCloseTo((next.end! - next.start) * 2)
  })

  it('puede sonar una sola mano', async () => {
    t.state().setHands('left')
    await t.state().play(document)
    t.advance(duration + 1)
    const left = notes.filter(({ hand }) => hand === 'left').map(({ midi }) => midi)
    expect(t.taken().map(({ midi }) => midi)).toEqual(left)
  })

  it('si la autora mueve el cursor, sigue desde ahí', async () => {
    await t.state().play(document)
    t.advance(0.5)
    t.editorUi.getState().setCursor(ids[3]!)
    expect(t.state().seconds()).toBeCloseTo(measureStarts.get(ids[3]!)!)
    expect(t.state().status).toBe('playing')
  })

  it('al pasar a Tocar/Grabar se para; a Editar, no', async () => {
    await t.state().play(document)
    t.editorUi.getState().setMode('edit')
    expect(t.state().status).toBe('playing')
    t.editorUi.getState().setMode('play')
    expect(t.state().status).toBe('stopped')
  })
})

describe('preparar el sonido', () => {
  it('si se para mientras se carga, no empieza', async () => {
    let loaded = (): void => undefined
    t.engine.load.mockReturnValueOnce(new Promise((resolve) => (loaded = resolve)))
    const playing = t.state().play(document)
    expect(t.state().status).toBe('loading')
    t.state().stop()
    loaded()
    await playing
    expect(t.state().status).toBe('stopped')
    expect(t.taken()).toEqual([])
  })

  it('si falla lo dice, y se puede volver a intentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    t.engine.load.mockRejectedValueOnce(new Error('sin ficheros'))
    await t.state().play(document)
    expect(t.state()).toMatchObject({ status: 'stopped', failed: true })
    await t.state().play(document)
    expect(t.state()).toMatchObject({ status: 'playing', failed: false })
  })
})

it('una nota suelta suena, salvo si ya se está reproduciendo (H-048 CA6)', async () => {
  await t.state().preview(64)
  expect(t.taken()).toMatchObject([{ midi: 64 }])
  await t.state().play(document)
  t.taken()
  await t.state().preview(64)
  expect(t.taken()).toEqual([])
})
