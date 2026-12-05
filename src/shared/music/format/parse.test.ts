import { describe, expect, it } from 'vitest'
import { parseChordInput, parsePitchInput } from './parse'
import type { MusicFormatOptions } from './types'

const esSolfege: MusicFormatOptions = {
  locale: 'es',
  noteNaming: 'solfege',
  chordNaming: 'american'
}
const esLetters: MusicFormatOptions = { ...esSolfege, noteNaming: 'letters' }
const esLatinLetters: MusicFormatOptions = { ...esLetters, chordNaming: 'latin' }
const en: MusicFormatOptions = { locale: 'en-GB', noteNaming: 'letters', chordNaming: 'american' }

describe('parsePitchInput', () => {
  it.each([
    ['sib', { step: 'B', alter: -1 }],
    ['Sib', { step: 'B', alter: -1 }],
    ['SIB', { step: 'B', alter: -1 }],
    ['do#', { step: 'C', alter: 1 }],
    ['Fa#4', { step: 'F', alter: 1, octave: 4 }],
    ['fa♯4', { step: 'F', alter: 1, octave: 4 }],
    ['solx3', { step: 'G', alter: 2, octave: 3 }],
    ['mibb', { step: 'E', alter: -2 }],
    ['do-1', { step: 'C', alter: 0, octave: -1 }],
    // Con solfeo también se aceptan letras.
    ['Bb', { step: 'B', alter: -1 }],
    ['C4', { step: 'C', alter: 0, octave: 4 }]
  ])('español con solfeo: "%s"', (text, expected) => {
    expect(parsePitchInput(text, esSolfege)).toEqual(expected)
  })

  it.each([
    ['Bb', { step: 'B', alter: -1 }],
    ['B', { step: 'B', alter: 0 }],
    ['B♭3', { step: 'B', alter: -1, octave: 3 }],
    ['F𝄪4', { step: 'F', alter: 2, octave: 4 }],
    ['C𝄫', { step: 'C', alter: -2 }],
    ['c#5', { step: 'C', alter: 1, octave: 5 }],
    [' Eb ', { step: 'E', alter: -1 }]
  ])('en-GB: "%s"', (text, expected) => {
    expect(parsePitchInput(text, en)).toEqual(expected)
  })

  it.each(['sib', 'do', 'Fa#'])('sin solfeo no acepta "%s"', (text) => {
    expect(parsePitchInput(text, en)).toBeNull()
    expect(parsePitchInput(text, esLetters)).toBeNull()
  })

  it.each(['bb', 'H', 'X#', '', 'C#x', 'do4.5', 'Cbbb'])('rechaza "%s"', (text) => {
    expect(parsePitchInput(text, esSolfege)).toBeNull()
    expect(parsePitchInput(text, en)).toBeNull()
  })
})

describe('parseChordInput', () => {
  it.each([
    ['F#m7', 'F#m7'],
    ['F♯m7', 'F#m7'],
    ['B♭maj7', 'Bbmaj7'],
    ['Cm7♭5', 'Cm7b5'],
    ['C°7', 'Cdim7'],
    ['Cø', 'Cm7b5'],
    ['CΔ', 'Cmaj7'],
    ['C/E', 'C/E'],
    ['Bb / D', 'Bb/D'],
    ['N.C.', 'N.C.'],
    ['nc', 'N.C.'],
    ['Fadd9', 'Fadd9'],
    ['Faug', 'Faug']
  ])('"%s" → %s (en los dos idiomas)', (text, expected) => {
    expect(parseChordInput(text, en)).toBe(expected)
    expect(parseChordInput(text, esSolfege)).toBe(expected)
  })

  it('solfeo en español (con nombres en solfeo o cifrado latino)', () => {
    expect(parseChordInput('Lam', esSolfege)).toBe('Am')
    expect(parseChordInput('Si♭/Re', esSolfege)).toBe('Bb/D')
    expect(parseChordInput('Fa#m7', esSolfege)).toBe('F#m7')
    expect(parseChordInput('sol7', esSolfege)).toBe('G7')
    expect(parseChordInput('Lam', esLatinLetters)).toBe('Am')
    // Con letras y cifrado americano, el solfeo no se acepta.
    expect(parseChordInput('Lam', esLetters)).toBeNull()
    expect(parseChordInput('Lam', en)).toBeNull()
  })

  it.each(['Hm', 'C/X', 'Cxyz', '', 'C/E/G', 'bbm'])('rechaza "%s"', (text) => {
    expect(parseChordInput(text, esSolfege)).toBeNull()
  })
})
