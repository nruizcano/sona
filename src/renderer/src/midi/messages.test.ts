import { describe, expect, it } from 'vitest'
import { parseMidiMessage } from './messages'

describe('parseMidiMessage', () => {
  it('reconoce note on y note off en cualquier canal', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({ type: 'noteOn', note: 60, velocity: 100 })
    expect(parseMidiMessage([0x9f, 21, 1])).toEqual({ type: 'noteOn', note: 21, velocity: 1 })
    expect(parseMidiMessage([0x80, 60, 64])).toEqual({ type: 'noteOff', note: 60 })
    expect(parseMidiMessage([0x83, 108, 0])).toEqual({ type: 'noteOff', note: 108 })
  })

  it('trata un note on con velocidad 0 como note off', () => {
    expect(parseMidiMessage([0x90, 64, 0])).toEqual({ type: 'noteOff', note: 64 })
  })

  it('reconoce el pedal de resonancia (CC 64) con el umbral de 64', () => {
    expect(parseMidiMessage([0xb0, 64, 127])).toEqual({ type: 'sustain', down: true })
    expect(parseMidiMessage([0xb0, 64, 64])).toEqual({ type: 'sustain', down: true })
    expect(parseMidiMessage([0xb0, 64, 63])).toEqual({ type: 'sustain', down: false })
  })

  it('reconoce "todas las notas fuera" (CC 120 y 123)', () => {
    expect(parseMidiMessage([0xb0, 123, 0])).toEqual({ type: 'allNotesOff' })
    expect(parseMidiMessage([0xb0, 120, 0])).toEqual({ type: 'allNotesOff' })
  })

  it('ignora lo demás: active sensing, SysEx, otros controles y mensajes cortos', () => {
    expect(parseMidiMessage([0xfe])).toBeNull()
    expect(parseMidiMessage([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7])).toBeNull()
    expect(parseMidiMessage([0xb0, 67, 127])).toBeNull()
    expect(parseMidiMessage([0xc0, 5])).toBeNull()
    expect(parseMidiMessage([])).toBeNull()
  })
})
