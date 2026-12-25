import { describe, expect, it } from 'vitest'
import { COVER_SHEET, EMPTY_FIELDS, sheetValue } from '../test/songSheet'
import {
  arrangementFieldsFrom,
  copyArrangementName,
  newArrangementName
} from './arrangementDefaults'

const numbered = (number: number): string => `Arreglo ${number}`
const copyOf = (name: string, number: number): string =>
  number === 1 ? `${name} (copia)` : `${name} (copia ${number})`

describe('arrangementFieldsFrom', () => {
  it('propone los valores elegidos en la ficha', () => {
    const fields = {
      ...EMPTY_FIELDS,
      key: [
        sheetValue({ tonic: 'C', mode: 'major' }, { isSelected: false }),
        sheetValue({ tonic: 'Eb', mode: 'minor' })
      ],
      timeSignature: [sheetValue({ beats: 6, beatType: 8 })],
      tempo: [sheetValue({ bpm: 72.6 })]
    }
    expect(arrangementFieldsFrom({ fields }, 'Arreglo 1')).toEqual({
      name: 'Arreglo 1',
      key: 'Eb:minor',
      beats: '6',
      beatType: '8',
      bpm: '73'
    })
  })

  it('lo que la ficha no sabe: do mayor, 4/4 y 90', () => {
    expect(arrangementFieldsFrom(COVER_SHEET, 'Arreglo 1')).toEqual({
      name: 'Arreglo 1',
      key: 'C:major',
      beats: '4',
      beatType: '4',
      bpm: '90'
    })
  })

  it.each([
    ['dorian', 'D:minor'],
    ['mixolydian', 'D:major']
  ] as const)('en modo %s, la mayor o menor con su misma tercera', (mode, key) => {
    const fields = { ...EMPTY_FIELDS, key: [sheetValue({ tonic: 'D', mode })] }
    expect(arrangementFieldsFrom({ fields }, 'x').key).toBe(key)
  })
})

describe('nombres por defecto', () => {
  it('numera el nuevo sin repetir ninguno', () => {
    expect(newArrangementName([], numbered)).toBe('Arreglo 1')
    expect(newArrangementName(['Fácil'], numbered)).toBe('Arreglo 2')
    expect(newArrangementName(['Arreglo 2', 'Arreglo 3'], numbered)).toBe('Arreglo 4')
  })

  it('la copia no repite ninguno y respeta el máximo de caracteres', () => {
    expect(copyArrangementName('Fácil', ['Fácil'], copyOf)).toBe('Fácil (copia)')
    expect(copyArrangementName('Fácil', ['Fácil', 'Fácil (copia)'], copyOf)).toBe('Fácil (copia 2)')
    const long = copyArrangementName('x'.repeat(200), [], copyOf)
    expect(long).toHaveLength(200)
    expect(long.endsWith(' (copia)')).toBe(true)
  })
})
