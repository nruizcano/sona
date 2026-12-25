import { describe, expect, it } from 'vitest'
import type { KeySignature, Note, StaffMeasure } from '../domain/score'
import { chord, note, rest, voice } from '../domain/testScore'
import { accidentalsToDisplay } from './accidentals'
import { midiOf } from './format/pitch'
import type { Alter, Step } from './format/types'

const C: KeySignature = { tonic: 'C', mode: 'major' }

/** `F#4` → nota. */
function n(name: string, extra: Partial<Note> = {}): Note {
  const [, step, sign, octave] = /^([A-G])(#|b)?(\d)$/.exec(name)!
  const alter: Alter = sign === '#' ? 1 : sign === 'b' ? -1 : 0
  const spelling = { step: step as Step, alter, octave: Number(octave) }
  return { ...note(60), midi: midiOf(spelling), spelling, ...extra }
}
const staff = (...notes: Note[]): StaffMeasure => ({
  voices: [voice(...notes.map((item) => chord(4, item)))]
})

/** Lo que muestra cada nota: `!` alteración, `?` de cortesía, `-` nada. */
function shown(
  measure: StaffMeasure,
  key: KeySignature = C,
  previous?: StaffMeasure,
  previousKey = C
): string {
  const result = accidentalsToDisplay(
    measure,
    key,
    previous && { staff: previous, key: previousKey }
  )
  const marks = { accidental: '!', cautionary: '?' }
  return measure.voices
    .map(({ events }) =>
      events
        .flatMap((event) => (event.kind === 'chord' ? event.notes : []))
        .map(({ id }) => (result.has(id) ? marks[result.get(id)!] : '-'))
        .join('')
    )
    .join(' ')
}

describe('accidentalsToDisplay', () => {
  it('dura hasta el final del compás, y el becuadro la quita', () => {
    expect(shown(staff(n('F#4'), n('F#4'), n('F4'), n('F4')))).toBe('!-!-')
  })

  it('no repite lo que ya está en la armadura', () => {
    const D: KeySignature = { tonic: 'D', mode: 'major' }
    expect(shown(staff(n('F#4'), n('C#5'), n('F4'), n('B4')), D)).toBe('--!-')
    expect(shown(staff(n('Eb4'), n('E4')), { tonic: 'C', mode: 'minor' })).toBe('-!')
  })

  it('cada octava cuenta aparte, con cortesía si es distinta', () => {
    expect(shown(staff(n('F#4'), n('F#5'), n('F4')))).toBe('!!!')
    expect(shown(staff(n('F#4'), n('F5'), n('F5')))).toBe('!?-')
  })

  it('las dos voces comparten lo escrito', () => {
    const both: StaffMeasure = {
      voices: [voice(chord(4, n('F#4')), rest(4)), voice(rest(4), chord(4, n('F#4')))]
    }
    expect(shown(both)).toBe('! -')
  })

  it('cortesía en el compás siguiente, solo la primera vez', () => {
    expect(shown(staff(n('F5'), n('F4')), C, staff(n('F#4')))).toBe('?-')
    expect(shown(staff(n('F#4')), C, staff(n('F#4')))).toBe('!')
    expect(shown(staff(n('G4')), C, staff(n('F#4')))).toBe('-')
  })

  it('la continuación de una ligadura no muestra nada', () => {
    const before = staff(n('F#4', { tieToNext: true }))
    expect(shown(staff(n('F#4'), n('F4')), C, before)).toBe('-?')
    expect(shown(staff(n('F#4'), n('F#4')), C, before)).toBe('-!')
  })

  it('en un cambio de tonalidad, sin cortesía si la nueva armadura ya la lleva', () => {
    const G: KeySignature = { tonic: 'G', mode: 'major' }
    expect(shown(staff(n('F#4')), G, staff(n('F#4')))).toBe('-')
  })

  it('respeta lo que se elija a mano', () => {
    expect(
      shown(
        staff(
          n('G4', { accidentalDisplay: 'force' }),
          n('A4', { accidentalDisplay: 'cautionary' }),
          n('F#4', { accidentalDisplay: 'hide' }),
          n('F#4')
        )
      )
    ).toBe('!?-!')
  })
})
