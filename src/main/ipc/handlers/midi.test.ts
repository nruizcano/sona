import { describe, expect, it } from 'vitest'
import { PREFERRED_MIDI_INPUT_KEYS } from '../../midi/preferredInput'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createMidiHandlers } from './midi'

const PIANO = { id: 'input-0-1234567890', name: 'Roland Digital Piano' }

function handlers(initial: Record<string, string> = {}) {
  const store = createMemorySettingsStore(initial)
  return { store, all: failingHandlers(createMidiHandlers({ store })) }
}

const strict = { validateOutput: true } as const

describe('handlers de midi (SONA-48)', () => {
  it('midi:getPreferredInput devuelve null si no hay piano guardado', async () => {
    const result = await dispatch('midi:getPreferredInput', [], handlers().all, strict)
    expect(result).toEqual({ ok: true, value: null })
  })

  it('midi:getPreferredInput devuelve el piano guardado', async () => {
    const { all } = handlers({ 'midi.inputId': PIANO.id, 'midi.inputName': PIANO.name })
    const result = await dispatch('midi:getPreferredInput', [], all, strict)
    expect(result).toEqual({ ok: true, value: PIANO })
  })

  it('midi:getPreferredInput devuelve null si lo guardado está roto', async () => {
    const { all } = handlers({ 'midi.inputId': '' })
    const result = await dispatch('midi:getPreferredInput', [], all, strict)
    expect(result).toEqual({ ok: true, value: null })
  })

  it('midi:setPreferredInput guarda y devuelve el piano; con null lo borra', async () => {
    const { store, all } = handlers()
    expect(await dispatch('midi:setPreferredInput', [{ input: PIANO }], all, strict)).toEqual({
      ok: true,
      value: PIANO
    })
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBe(PIANO.id)
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBe(PIANO.name)

    expect(await dispatch('midi:setPreferredInput', [{ input: null }], all, strict)).toEqual({
      ok: true,
      value: null
    })
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBeUndefined()
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBeUndefined()
  })

  it.each([
    [undefined],
    [null],
    [PIANO],
    [{}],
    [{ input: { id: '', name: 'Roland' } }],
    [{ input: { id: 'abc' } }],
    [{ input: { id: 'abc', name: 'x'.repeat(257) } }],
    [{ input: { ...PIANO, manufacturer: 'Roland' } }],
    [{ input: PIANO, extra: true }]
  ])('midi:setPreferredInput rechaza %j sin guardar nada', async (input) => {
    const { store, all } = handlers()
    const result = await dispatch('midi:setPreferredInput', [input], all, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.id)).toBeUndefined()
    expect(store.get(PREFERRED_MIDI_INPUT_KEYS.name)).toBeUndefined()
  })
})
