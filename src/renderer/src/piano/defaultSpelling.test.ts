import { describe, expect, it } from 'vitest'
import { createMusicFormatter } from '@shared/music/format'
import { defaultSpelling } from './defaultSpelling'

describe('defaultSpelling', () => {
  it('deletrea con la tabla por defecto de do mayor (ortografia.md, regla 4)', () => {
    const names = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71].map((midi) => {
      const { step, alter } = defaultSpelling(midi)
      return `${step}${alter === 1 ? '#' : alter === -1 ? 'b' : ''}`
    })
    expect(names).toEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
  })

  it('usa la octava científica: do central = 4, la0 y do8 en los extremos', () => {
    expect(defaultSpelling(60).octave).toBe(4)
    expect(defaultSpelling(21)).toEqual({ step: 'A', alter: 0, octave: 0 })
    expect(defaultSpelling(108)).toEqual({ step: 'C', alter: 0, octave: 8 })
  })

  it('se formatea según el idioma y la forma larga accesible', () => {
    const es = createMusicFormatter({
      locale: 'es',
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
    const en = createMusicFormatter({
      locale: 'en-GB',
      noteNaming: 'letters',
      chordNaming: 'american'
    })
    expect(es.pitch(defaultSpelling(61))).toBe('Do♯4')
    expect(es.pitch(defaultSpelling(61), { context: 'long' })).toBe('do sostenido 4')
    expect(en.pitch(defaultSpelling(61))).toBe('C♯4')
    expect(en.pitch(defaultSpelling(61), { context: 'long' })).toBe('C sharp 4')
  })
})
