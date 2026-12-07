import { describe, expect, it } from 'vitest'
import { MIDI_PORT_FIELD_MAX_LENGTH } from '@shared/midi/preferredInput'
import { createMemorySettingsStore } from '../settings/store'
import {
  PREFERRED_MIDI_INPUT_KEYS,
  readPreferredMidiInput,
  writePreferredMidiInput
} from './preferredInput'

const PIANO = { id: 'input-0-1234567890', name: 'Roland Digital Piano' }

describe('piano preferido en settings (SONA-48)', () => {
  it('sin nada guardado, null', () => {
    expect(readPreferredMidiInput(createMemorySettingsStore())).toBeNull()
  })

  it('guarda las dos claves y las lee', () => {
    const store = createMemorySettingsStore()
    writePreferredMidiInput(store, PIANO)
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBe(PIANO.id)
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBe(PIANO.name)
    expect(readPreferredMidiInput(store)).toEqual(PIANO)
  })

  it('admite un nombre vacío (puerto sin nombre)', () => {
    const store = createMemorySettingsStore()
    writePreferredMidiInput(store, { id: 'x', name: '' })
    expect(readPreferredMidiInput(store)).toEqual({ id: 'x', name: '' })
  })

  it('sustituye el piano anterior', () => {
    const store = createMemorySettingsStore()
    writePreferredMidiInput(store, PIANO)
    writePreferredMidiInput(store, { id: 'otro', name: 'Yamaha P-125' })
    expect(readPreferredMidiInput(store)).toEqual({ id: 'otro', name: 'Yamaha P-125' })
  })

  it('null borra las dos claves (y no falla si no había nada)', () => {
    const store = createMemorySettingsStore()
    writePreferredMidiInput(store, null)
    writePreferredMidiInput(store, PIANO)
    writePreferredMidiInput(store, null)
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBeUndefined()
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBeUndefined()
    expect(readPreferredMidiInput(store)).toBeNull()
  })

  it.each([
    ['falta el nombre', { 'midi.inputId': 'abc' }],
    ['falta el id', { 'midi.inputName': 'Roland' }],
    ['id vacío', { 'midi.inputId': '', 'midi.inputName': 'Roland' }],
    [
      'id demasiado largo',
      { 'midi.inputId': 'a'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1), 'midi.inputName': 'Roland' }
    ],
    [
      'nombre demasiado largo',
      { 'midi.inputId': 'abc', 'midi.inputName': 'a'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1) }
    ]
  ])('valor roto (%s): null sin lanzar', (_case, initial) => {
    expect(readPreferredMidiInput(createMemorySettingsStore(initial))).toBeNull()
  })

  it.each([
    [{ id: '', name: 'Roland' }],
    [{ id: 'abc', name: 'a'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1) }],
    [{ id: 'abc' }],
    [{ id: 'abc', name: 'Roland', manufacturer: 'Roland' }]
  ])('rechaza %j sin guardar nada', (input) => {
    const store = createMemorySettingsStore()
    expect(() => {
      writePreferredMidiInput(store, input as never)
    }).toThrow()
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBeUndefined()
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBeUndefined()
  })
})
