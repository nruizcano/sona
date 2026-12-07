import { describe, expect, it } from 'vitest'
import {
  DEFAULT_KEYBOARD_DIMENSIONS,
  PIANO_HIGHEST,
  PIANO_LOWEST,
  isBlackKey,
  layoutKeyboard
} from './keyboardLayout'

const { whiteWidth, blackWidth } = DEFAULT_KEYBOARD_DIMENSIONS

describe('layoutKeyboard', () => {
  it('el piano de 88 teclas tiene 52 blancas y 36 negras, de la0 a do8', () => {
    const layout = layoutKeyboard()
    expect(layout.keys).toHaveLength(88)
    expect(layout.keys.filter((k) => !k.black)).toHaveLength(52)
    expect(layout.keys.filter((k) => k.black)).toHaveLength(36)
    expect(layout.low).toBe(PIANO_LOWEST)
    expect(layout.high).toBe(PIANO_HIGHEST)
    expect(layout.width).toBe(52 * whiteWidth)
  })

  it('pone las blancas seguidas y las negras sobre la separación, después de las blancas', () => {
    const layout = layoutKeyboard(60, 64) // do4–mi4
    expect(layout.keys.map((k) => k.midi)).toEqual([60, 62, 64, 61, 63])
    const csharp = layout.keys.find((k) => k.midi === 61)
    expect(csharp?.x).toBe(whiteWidth - blackWidth / 2)
    expect(layout.keys.find((k) => k.midi === 64)?.x).toBe(2 * whiteWidth)
  })

  it('amplía a la blanca vecina si un extremo es negro', () => {
    const layout = layoutKeyboard(61, 66)
    expect(layout.low).toBe(60)
    expect(layout.high).toBe(67)
  })

  it('rechaza rangos no válidos', () => {
    expect(() => layoutKeyboard(70, 60)).toThrow(RangeError)
    expect(() => layoutKeyboard(0.5, 60)).toThrow(RangeError)
  })

  it('distingue las teclas negras', () => {
    expect([60, 61, 62, 63, 64, 65, 66].map(isBlackKey)).toEqual([
      false,
      true,
      false,
      true,
      false,
      false,
      true
    ])
  })
})
