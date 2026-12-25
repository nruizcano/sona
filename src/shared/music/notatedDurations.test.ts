import { describe, expect, it } from 'vitest'
import { fraction, sum, type Fraction } from '../domain/fraction'
import { durationOf, type TimeSignature } from '../domain/score'
import { fromTicks, meterOf } from './meter'
import { toNotatedDurations, type NotatedKind } from './notatedDurations'

/** "3/8" → fracción; "4/4" → compás. */
function frac(text: string): Fraction {
  const [n, d = 1] = text.split('/').map(Number)
  return fraction(n!, d)
}
function time(text: string): TimeSignature {
  const [beats, beatType] = text.split('/').map(Number)
  return { beats: beats!, beatType: beatType as TimeSignature['beatType'] }
}
/** Figuras como texto: `4. 8` = negra con puntillo y corchea. */
function write(signature: string, position: string, duration: string, kind: NotatedKind): string {
  return toNotatedDurations(frac(position), frac(duration), time(signature), kind)
    .map(({ base, dots }) => `${base}${'.'.repeat(dots)}`)
    .join(' ')
}

describe('toNotatedDurations: notas', () => {
  it.each([
    // notacion-mvp.md §2.2, 4/4
    ['4/4', '0', '1', '1'],
    ['4/4', '0', '3/4', '2.'],
    ['4/4', '1/4', '1/2', '2'],
    ['4/4', '1/4', '3/8', '4 8'],
    ['4/4', '1/8', '1/4', '4'],
    ['4/4', '3/8', '1/4', '8 8'],
    ['4/4', '1/8', '3/8', '8 4'],
    ['4/4', '0', '5/8', '2 8'],
    ['4/4', '7/8', '1/2', '8 4.'],
    ['4/4', '1/4', '3/4', '4 2'],
    ['4/4', '1/2', '3/8', '4.'],
    // Síncopa en 3/4 y 2/4
    ['3/4', '1/8', '1/4', '4'],
    ['3/4', '3/8', '1/4', '4'],
    ['2/4', '1/8', '1/4', '4'],
    ['3/4', '1/8', '5/8', '8 2'],
    // Dentro del pulso
    ['4/4', '1/16', '1/8', '8'],
    ['4/4', '1/16', '3/16', '8.'],
    ['4/4', '3/16', '1/8', '16 16'],
    ['4/4', '1/32', '3/32', '32 16'],
    // 6/8
    ['6/8', '0', '3/8', '4.'],
    ['6/8', '0', '3/4', '2.'],
    ['6/8', '1/8', '1/4', '4'],
    ['6/8', '1/4', '1/4', '8 8'],
    ['6/8', '0', '1/2', '4. 8'],
    // Otros
    ['9/8', '0', '9/8', '2. 4.'],
    ['12/8', '3/8', '9/8', '4. 2.'],
    ['2/2', '1/4', '1/2', '2'],
    ['5/4', '0', '5/4', '2. 2'],
    ['5/4', '1/2', '1/2', '4 4'],
    ['7/8', '0', '7/8', '2 4.'],
    ['7/8', '1/8', '1/4', '8 8']
  ])('%s, en %s, dura %s → %s', (signature, position, duration, expected) => {
    expect(write(signature, position, duration, 'note')).toBe(expected)
  })

  it('usa la agrupación del compás', () => {
    const values = toNotatedDurations(
      frac('0'),
      frac('3/8'),
      { ...time('7/8'), grouping: [3, 2, 2] },
      'note'
    )
    expect(values).toEqual([{ base: 4, dots: 1 }])
  })
})

describe('toNotatedDurations: silencios', () => {
  it.each([
    ['6/8', '0', '3/8', '4.'],
    ['4/4', '0', '3/4', '2 4'],
    ['4/4', '1/4', '3/4', '4 2'],
    ['4/4', '1/4', '1/2', '4 4'],
    ['4/4', '0', '3/8', '4 8'],
    ['4/4', '0', '3/16', '8 16'],
    ['4/4', '1/8', '1/4', '8 8'],
    ['4/4', '0', '1', '1'],
    ['3/4', '0', '1/2', '4 4'],
    ['3/4', '0', '3/4', '2.'],
    ['6/8', '0', '1/4', '8 8'],
    ['12/8', '0', '3/4', '4. 4.'],
    ['7/8', '1/4', '5/8', '4 4.']
  ])('%s, en %s, dura %s → %s', (signature, position, duration, expected) => {
    expect(write(signature, position, duration, 'rest')).toBe(expected)
  })
})

it('en todas las posiciones y duraciones las figuras suman justo la duración', () => {
  for (const signature of ['2/4', '3/4', '4/4', '2/2', '3/8', '6/8', '9/8', '12/8', '5/4', '7/8']) {
    const ts = time(signature)
    const { length } = meterOf(ts)
    // De fusa en fusa: 4 ticks.
    for (let start = 0; start < length; start += 4) {
      for (let end = start + 4; end <= length; end += 4) {
        const duration = fromTicks(end - start)
        for (const kind of ['note', 'rest'] as const) {
          const values = toNotatedDurations(fromTicks(start), duration, ts, kind)
          expect(sum(values.map(durationOf)), `${signature} ${start}-${end}`).toEqual(duration)
        }
      }
    }
  }
})

it('rechaza lo que solo se escribe con tresillos y las duraciones vacías', () => {
  expect(() => write('4/4', '0', '1/12', 'note')).toThrow(RangeError)
  expect(() => write('4/4', '1/12', '1/4', 'note')).toThrow(RangeError)
  expect(() => write('4/4', '0', '0', 'note')).toThrow(RangeError)
})

it('una nota que pasa de la barra sigue en el compás siguiente', () => {
  const values = toNotatedDurations(frac('0'), frac('2'), time('4/4'), 'note')
  expect(values).toEqual([
    { base: 1, dots: 0 },
    { base: 1, dots: 0 }
  ])
})
