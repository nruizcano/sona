import { expect, it } from 'vitest'
import { KEYBOARD } from './stage'
import { columnBend, strandAt } from './strands'

const HEIGHTS = [0.25, 0.5, 0.75, 1]
const times = Array.from({ length: 600 }, (_, index) => index / 60)

it('todo nace en la tecla y se aparta al subir, sin irse lejos', () => {
  for (const { midi } of KEYBOARD.keys) {
    expect(columnBend(midi, 0, 3)).toBeCloseTo(0)
    // Dentro del ancho de la tecla.
    expect(Math.abs(strandAt(midi, 0, 3).offset(0))).toBeLessThan(6)
  }
  const bends = times.map((time) => Math.abs(columnBend(60, 1, time)))
  expect(Math.max(...bends)).toBeGreaterThan(30)
  expect(Math.max(...bends)).toBeLessThan(80)
})

it('se deforma poco a poco: de una imagen a la siguiente apenas cambia', () => {
  for (const height of HEIGHTS) {
    for (const time of times) {
      const next = time + 1 / 60
      expect(Math.abs(columnBend(60, height, next) - columnBend(60, height, time))).toBeLessThan(2)
      const [before, after] = [strandAt(60, 1, time), strandAt(60, 1, next)]
      expect(Math.abs(after.offset(height) - before.offset(height))).toBeLessThan(4)
      expect(Math.abs(after.alpha - before.alpha)).toBeLessThan(0.02)
    }
  }
})

it('las hebras de una tecla son distintas entre sí, y las columnas también', () => {
  const tips = [0, 1, 2, 3].map((index) => strandAt(60, index, 2).offset(0.7).toFixed(3))
  expect(new Set(tips).size).toBe(4)
  expect(columnBend(60, 1, 2)).not.toBeCloseTo(columnBend(62, 1, 2))
})
