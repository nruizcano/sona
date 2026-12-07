import { describe, expect, it } from 'vitest'
import { parseDecimalInput } from './decimalInput'

describe('parseDecimalInput', () => {
  it.each([
    ['5', 5],
    ['7,50', 7.5],
    ['7.50', 7.5],
    [' 1,0801 ', 1.0801],
    ['0', 0],
    ['3,', 3],
    [',5', 0.5]
  ])('"%s" → %d', (text, value) => {
    expect(parseDecimalInput(text)).toBe(value)
  })

  it.each(['', '   ', 'abc', '-5', '+5', '1.000,50', '1,000.50', '5 €', '€5', '1e3', '5,5,5', ','])(
    '"%s" no es válido',
    (text) => {
      expect(parseDecimalInput(text)).toBeNull()
    }
  )
})
