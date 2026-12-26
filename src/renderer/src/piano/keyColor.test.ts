import { expect, it } from 'vitest'
import type { StageColors } from '../theme/colors'
import { keyColor } from './keyColor'

const COLORS = {
  handRight: 'right',
  handLeft: 'left',
  handNone: 'none',
  fx: { glows: ['low', 'mid', 'high'], spark: 'spark', intensity: 0 }
} as unknown as StageColors

it('con mano, el color de la mano; sin mano, del grave al agudo', () => {
  expect(keyColor('right', 60, COLORS)).toBe('right')
  expect(keyColor('left', 60, COLORS)).toBe('left')
  expect(keyColor('none', 21, COLORS)).toBe('low')
  expect(keyColor('none', 108, COLORS)).toBe('high')
  // Entre medias, una mezcla de los dos vecinos.
  expect(keyColor('none', 40, COLORS)).toBe('color-mix(in oklab, mid 44%, low)')
  expect(keyColor('none', 90, COLORS)).toBe('color-mix(in oklab, high 59%, mid)')
})

it('fuera del piano usa el color del extremo, y sin halos, el gris', () => {
  expect(keyColor('none', 0, COLORS)).toBe('low')
  expect(keyColor('none', 127, COLORS)).toBe('high')
  const plain = { ...COLORS, fx: { ...COLORS.fx, glows: [] } }
  expect(keyColor('none', 60, plain)).toBe('none')
})
