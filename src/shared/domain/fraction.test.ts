import { describe, expect, it } from 'vitest'
import { add, compare, divide, equals, fraction, multiply, subtract, sum } from './fraction'

describe('fraction', () => {
  it('simplifica y deja el signo arriba', () => {
    expect(fraction(6, 8)).toEqual({ n: 3, d: 4 })
    expect(fraction(1, -2)).toEqual({ n: -1, d: 2 })
    expect(fraction(0, -5)).toEqual({ n: 0, d: 1 })
    expect(fraction(3)).toEqual({ n: 3, d: 1 })
  })

  it('rechaza decimales y el denominador 0', () => {
    expect(() => fraction(0.5, 1)).toThrow(RangeError)
    expect(() => fraction(1, 0)).toThrow(RangeError)
    expect(() => divide(fraction(1), fraction(0))).toThrow(RangeError)
  })
})

describe('operaciones', () => {
  const quarter = fraction(1, 4)
  const third = fraction(1, 3)

  it('tres corcheas de tresillo son justo una negra', () => {
    expect(sum([fraction(1, 12), fraction(1, 12), fraction(1, 12)])).toEqual(quarter)
  })

  it('suma, resta, multiplica y divide', () => {
    expect(add(quarter, third)).toEqual({ n: 7, d: 12 })
    expect(subtract(quarter, third)).toEqual({ n: -1, d: 12 })
    expect(multiply(quarter, third)).toEqual({ n: 1, d: 12 })
    expect(divide(quarter, third)).toEqual({ n: 3, d: 4 })
    expect(sum([])).toEqual({ n: 0, d: 1 })
  })

  it('compara', () => {
    expect(compare(quarter, third)).toBeLessThan(0)
    expect(compare(third, quarter)).toBeGreaterThan(0)
    expect(equals({ n: 2, d: 8 }, quarter)).toBe(true)
  })
})
