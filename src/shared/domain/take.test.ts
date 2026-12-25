import { expect, it } from 'vitest'
import { RawMidiEventSchema } from './take'

it.each([
  ['nota', [0, 0x90, 60, 80]],
  ['pedal, con decimales en el tiempo', [12.5, 0xb0, 64, 127]],
  ['cambio de programa, con un solo dato', [3, 0xc0, 5]]
])('acepta: %s', (_, event) => {
  expect(RawMidiEventSchema.parse(event)).toEqual(event)
})

it.each([
  ['Active Sensing', [0, 0xfe, 0]],
  ['un dato de más de 7 bits', [0, 0x90, 128, 80]],
  ['un tiempo negativo', [-1, 0x90, 60, 80]],
  ['elementos de más', [0, 0x90, 60, 80, 1]]
])('rechaza: %s', (_, event) => {
  expect(RawMidiEventSchema.safeParse(event).success).toBe(false)
})
