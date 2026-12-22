import { describe, expect, it } from 'vitest'
import type { MusicFormatOptions } from './format'
import { chordDegree } from './degrees'
import {
  PROGRESSION_MAX_LENGTH,
  hasChords,
  parseProgression,
  parseProgressionInput,
  stringifyProgression
} from './progression'

const ES: MusicFormatOptions = { locale: 'es', noteNaming: 'solfege', chordNaming: 'american' }
const EN: MusicFormatOptions = { locale: 'en-GB', noteNaming: 'letters', chordNaming: 'american' }

function parsed(text: string) {
  const result = parseProgression(text)
  if (!result.ok) throw new Error(`${text}: ${result.error.code}`)
  return result.progression
}

describe('parseProgression (ficha.md §3.2)', () => {
  it('compases, pulsos, reparto igual, N.C. y repetición de compás', () => {
    expect(parsed('| C . G . | Am F | % | N.C. |')).toEqual({
      blocks: [
        {
          times: 1,
          bars: [
            {
              kind: 'cells',
              cells: [
                { kind: 'chord', symbol: 'C' },
                { kind: 'hold' },
                { kind: 'chord', symbol: 'G' },
                { kind: 'hold' }
              ]
            },
            {
              kind: 'cells',
              cells: [
                { kind: 'chord', symbol: 'Am' },
                { kind: 'chord', symbol: 'F' }
              ]
            },
            { kind: 'repeat' },
            { kind: 'cells', cells: [{ kind: 'noChord' }] }
          ]
        }
      ]
    })
  })

  it('bloques repetidos con compases antes y después', () => {
    const progression = parsed('| Am | [ | C | G | ] x2 | F |')
    expect(progression.blocks.map(({ times, bars }) => [times, bars.length])).toEqual([
      [1, 1],
      [2, 2],
      [1, 1]
    ])
  })

  it.each(['Am7', 'F/A', 'Gsus4', 'Bbmaj7', 'E7#9', 'C6/9', 'Dm7b5', 'F#m(maj7)', 'Cadd9'])(
    'acepta %s',
    (symbol) => {
      expect(parseProgression(`| ${symbol} |`).ok).toBe(true)
    }
  )

  it.each([
    ['', 'empty', null],
    [' | ', 'empty', null],
    ['| C | | G |', 'emptyBar', null],
    ['| C | Hm |', 'invalidChord', 'Hm'],
    ['| Lam |', 'invalidChord', 'Lam'],
    // Tonal los reconoce como tipos sin fundamental: no son acordes.
    ['| 7 |', 'invalidChord', '7'],
    ['| . C |', 'misplacedHold', '.'],
    ['| % | C |', 'misplacedRepeat', '%'],
    ['| C | % G |', 'misplacedRepeat', '%'],
    ['[ | C | G |', 'invalidBlock', '['],
    ['| C | ] x2', 'invalidBlock', ']'],
    ['[ ] x2', 'invalidBlock', '['],
    ['[ | C | [ | G | ] x2 ] x2', 'invalidBlock', '['],
    ['[ | C | G | ]', 'invalidRepeatCount', null],
    ['[ | C | G | ] x1', 'invalidRepeatCount', 'x1'],
    ['[ | C | G | ] x99', 'invalidRepeatCount', 'x99'],
    ['C '.repeat(PROGRESSION_MAX_LENGTH), 'tooLong', null]
  ])('%j → %s', (text, code, token) => {
    expect(parseProgression(text)).toEqual({ ok: false, error: { code, token } })
  })

  it('stringifyProgression da la forma canónica, estable al volver a analizarla', () => {
    const text = stringifyProgression(parsed('C . G .|| Am   F |[|C|G|]x2'))
    expect(text).toBe('| C . G . | Am F | [ | C | G | ] x2')
    expect(stringifyProgression(parsed(text))).toBe(text)
  })

  it('un `.` al principio de un compás mantiene el acorde del anterior', () => {
    expect(parseProgression('| C | . . G . |').ok).toBe(true)
  })

  it('hasChords: solo N.C. no cuenta', () => {
    expect(hasChords(parsed('| N.C. | % |'))).toBe(false)
    expect(hasChords(parsed('| N.C. | C |'))).toBe(true)
  })
})

describe('parseProgressionInput', () => {
  const stored = (text: string, options: MusicFormatOptions) => {
    const result = parseProgressionInput(text, options)
    return result.ok ? stringifyProgression(result.progression) : result.error.code
  }

  it('lo tecleado se guarda en ASCII americano', () => {
    expect(stored('| F♯m7 | B♭/D . C6/9 . |', EN)).toBe('| F#m7 | Bb/D . C6/9 . |')
    expect(stored('Lam | Si♭/Re | n.c.', ES)).toBe('| Am | Bb/D | N.C. |')
    expect(stored('Lam', EN)).toBe('invalidChord')
  })
})

describe('chordDegree', () => {
  it.each([
    ['C', 'I'],
    ['Am', 'vi'],
    ['Dm7', 'ii7'],
    ['G7', 'V7'],
    ['Fmaj7', 'IVmaj7'],
    ['Fm', 'iv'],
    ['Bb', '♭VII'],
    ['Ab', '♭VI'],
    ['F#dim', '♯iv°'],
    ['Bm7b5', 'viiø7'],
    ['Gsus4', 'Vsus4'],
    ['Caug', 'I+'],
    ['C/E', 'I'],
    ['E7', 'III7']
  ])('do mayor: %s → %s', (symbol, degree) => {
    expect(chordDegree(symbol, { tonic: 'C', mode: 'major' })).toBe(degree)
  })

  it.each([
    ['Am', 'i'],
    ['F', 'VI'],
    ['G', 'VII'],
    ['E7', 'V7'],
    ['G#dim7', '♯vii°7'],
    ['Am(maj7)', 'i(maj7)']
  ])('la menor: %s → %s', (symbol, degree) => {
    expect(chordDegree(symbol, { tonic: 'A', mode: 'minor' })).toBe(degree)
  })

  it('no cambia al transportar (ficha.md §6.2)', () => {
    const degrees = (text: string, tonic: string) =>
      stringifyProgression(parsed(text), (s) => chordDegree(s, { tonic, mode: 'major' }) ?? s)
    expect(degrees('| E . B . | C#m . A . |', 'E')).toBe('| I . V . | vi . IV . |')
    expect(degrees('| Eb . Bb . | Cm . Ab . |', 'Eb')).toBe('| I . V . | vi . IV . |')
  })

  it('N.C. o símbolos no válidos → null', () => {
    expect(chordDegree('N.C.', { tonic: 'C', mode: 'major' })).toBeNull()
    expect(chordDegree('Hm', { tonic: 'C', mode: 'major' })).toBeNull()
  })
})
