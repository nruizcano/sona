import { describe, expect, it } from 'vitest'
import type { MidiEvent } from '../midi/messages'
import { INITIAL_PIANO_KEYS, pianoKeysReducer, soundingNotes } from './pianoKeys'

const run = (...events: MidiEvent[]) => events.reduce(pianoKeysReducer, INITIAL_PIANO_KEYS)
const on = (note: number, velocity = 80): MidiEvent => ({ type: 'noteOn', note, velocity })
const off = (note: number): MidiEvent => ({ type: 'noteOff', note })
const pedal = (down: boolean): MidiEvent => ({ type: 'sustain', down })

describe('pianoKeysReducer', () => {
  it('enciende y apaga las teclas y recuerda la última nota', () => {
    const state = run(on(60), on(64, 100), off(60))
    expect([...soundingNotes(state)]).toEqual([64])
    expect(state.lastNote).toEqual({ note: 64, velocity: 100 })
  })

  it('con el pedal pisado, las teclas soltadas siguen sonando hasta levantarlo', () => {
    let state = run(pedal(true), on(60), off(60))
    expect([...soundingNotes(state)]).toEqual([60])
    expect(state.down.size).toBe(0)
    state = pianoKeysReducer(state, pedal(false))
    expect(soundingNotes(state).size).toBe(0)
  })

  it('una tecla mantenida por el pedal que se vuelve a tocar pasa a pulsada', () => {
    const state = run(pedal(true), on(60), off(60), on(60), pedal(false))
    expect([...soundingNotes(state)]).toEqual([60])
  })

  it('"todas las notas fuera" apaga todo y mantiene el pedal', () => {
    const state = run(pedal(true), on(60), off(60), on(62), { type: 'allNotesOff' })
    expect(soundingNotes(state).size).toBe(0)
    expect(state.pedal).toBe(true)
  })

  it('no cambia el estado con un note off de una tecla que no suena', () => {
    const state = run(on(60))
    expect(pianoKeysReducer(state, off(61))).toBe(state)
  })
})
