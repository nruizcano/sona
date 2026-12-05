import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MidiSysexEnabledError,
  MidiUnsupportedError,
  isMidiSupported,
  requestMidiInputAccess
} from './access'

/** `MIDIAccess` falso: lo justo para `access.ts`. */
class FakeMidiAccess extends EventTarget {
  readonly inputs = new Map<string, MIDIInput>()
  readonly outputs = new Map<string, MIDIOutput>()
  constructor(readonly sysexEnabled: boolean) {
    super()
  }
}

function fakePort(type: MIDIPortType, id = `${type}-1`): MIDIPort {
  return { id, type, name: `Puerto ${id}`, state: 'connected' } as unknown as MIDIPort
}

function stateChange(port: MIDIPort): Event {
  return Object.assign(new Event('statechange'), { port })
}

/** Instala un `navigator.requestMIDIAccess` falso (jsdom no lo tiene, ADR 0011 D4). */
function installRequestMidiAccess(access: FakeMidiAccess) {
  const request = vi.fn((..._args: unknown[]) => Promise.resolve(access))
  Object.defineProperty(navigator, 'requestMIDIAccess', { value: request, configurable: true })
  return request
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

describe('requestMidiInputAccess', () => {
  it('pide el acceso sin argumentos (sin SysEx)', async () => {
    const request = installRequestMidiAccess(new FakeMidiAccess(false))
    await requestMidiInputAccess()
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]).toEqual([])
  })

  it('rechaza un acceso con sysexEnabled: true', async () => {
    installRequestMidiAccess(new FakeMidiAccess(true))
    await expect(requestMidiInputAccess()).rejects.toBeInstanceOf(MidiSysexEnabledError)
  })

  it('falla si no hay Web MIDI', async () => {
    expect(isMidiSupported()).toBe(false)
    await expect(requestMidiInputAccess()).rejects.toBeInstanceOf(MidiUnsupportedError)
  })

  it('expone las entradas y no las salidas', async () => {
    const fake = new FakeMidiAccess(false)
    const input = fakePort('input') as MIDIInput
    fake.inputs.set(input.id, input)
    installRequestMidiAccess(fake)

    const access = await requestMidiInputAccess()
    expect(isMidiSupported()).toBe(true)
    expect([...access.inputs.values()]).toEqual([input])
    expect(access).not.toHaveProperty('outputs')
  })

  it('avisa solo de los cambios de entradas y permite darse de baja', async () => {
    const fake = new FakeMidiAccess(false)
    installRequestMidiAccess(fake)
    const access = await requestMidiInputAccess()
    const listener = vi.fn()
    const unsubscribe = access.onInputStateChange(listener)

    const input = fakePort('input')
    fake.dispatchEvent(stateChange(input))
    fake.dispatchEvent(stateChange(fakePort('output')))
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(input)

    unsubscribe()
    fake.dispatchEvent(stateChange(input))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
