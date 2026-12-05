import { describe, expect, it } from 'vitest'
import { findForbiddenEnUs } from './forbiddenEnUs'

const matches = (text: string): string[] => findForbiddenEnUs(text).map((found) => found.match)

describe('findForbiddenEnUs (ADR 0012 D11)', () => {
  it.each([
    'Quantise the take',
    'Harmonise, organise, customise, synchronise, recognise and analyse',
    'Quantisation settings',
    'Change the colour and behaviour of your favourite catalogue',
    'Centre, grey, cancelled, travelled',
    'A computer program',
    'The radio programme',
    'Your licence key',
    'Licensed under CC BY-SA',
    'Bar 12, bars 3–5, stave, grand stave',
    'Crotchet, quaver, minim, semibreve, dotted crotchet',
    'Anacrusis, leading note, semitone, tone, alla breve',
    'Perfect, imperfect and interrupted cadence',
    'Spread chord, pedalling, simple time',
    'File size, resize the window, oversized, prize, seize, citizen',
    'Bar {{measure}}' // los placeholders no son texto visible
  ])('acepta %j', (text) => {
    expect(findForbiddenEnUs(text)).toEqual([])
  })

  it.each([
    ['Quantize the take', ['Quantize']],
    ['quantization', ['quantization']],
    ['Harmonized and organizing', ['Harmonized', 'organizing']],
    ['Analyze it', ['Analyze']],
    ['color', ['color']],
    ['Colors', ['Colors']],
    ['behavior', ['behavior']],
    ['favorite', ['favorite']],
    ['center', ['center']],
    ['catalog', ['catalog']],
    ['gray', ['gray']],
    ['canceled', ['canceled']],
    ['traveled', ['traveled']],
    ['Open dialog', ['dialog']],
    ['A TV program', ['program']],
    ['Your license key', ['license']],
    ['Measure 12', ['Measure']],
    ['grand staff', ['staff']],
    ['quarter note', ['quarter note']],
    ['Eighth notes', ['Eighth notes']],
    ['pickup', ['pickup']],
    ['leading tone', ['leading tone']],
    ['half step', ['half step']],
    ['whole step', ['whole step']],
    ['cut time', ['cut time']],
    ['deceptive cadence', ['deceptive cadence']],
    ['half cadence', ['half cadence']],
    ['pedaling', ['pedaling']],
    ['rolled chord', ['rolled chord']],
    ['compound meter', ['compound meter']]
  ])('rechaza %j', (text, expected) => {
    expect(matches(text)).toEqual(expected)
  })

  it('cada hallazgo dice qué usar en su lugar', () => {
    for (const found of findForbiddenEnUs('quantize the color of the measure')) {
      expect(found.hint).not.toBe('')
    }
  })
})
