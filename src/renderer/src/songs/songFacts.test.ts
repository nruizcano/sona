import { describe, expect, it } from 'vitest'
import { keyFifths, MAX_KEY_FIFTHS } from '@shared/domain/songFacts'
import { decodeKeyChoice, encodeKeyChoice, KEY_CHOICES } from './songFacts'

describe('KEY_CHOICES', () => {
  it('ofrece las 15 tonalidades mayores con armadura real, por altura desde do', () => {
    expect(KEY_CHOICES.major.map(({ tonic }) => tonic)).toEqual([
      'C',
      'C#',
      'Db',
      'D',
      'Eb',
      'E',
      'F',
      'F#',
      'Gb',
      'G',
      'Ab',
      'A',
      'Bb',
      'B',
      'Cb'
    ])
  })

  it('ofrece las 15 tonalidades menores con armadura real', () => {
    expect(KEY_CHOICES.minor.map(({ tonic }) => tonic)).toEqual([
      'C',
      'C#',
      'D',
      'D#',
      'Eb',
      'E',
      'F',
      'F#',
      'G',
      'G#',
      'Ab',
      'A',
      'A#',
      'Bb',
      'B'
    ])
  })

  it('todas las que ofrece las acepta main (como mucho 7 alteraciones)', () => {
    for (const choices of Object.values(KEY_CHOICES)) {
      for (const { tonic, mode } of choices) {
        expect(Math.abs(keyFifths(tonic, mode) ?? Infinity)).toBeLessThanOrEqual(MAX_KEY_FIFTHS)
      }
    }
  })
})

describe('encodeKeyChoice / decodeKeyChoice', () => {
  it('ida y vuelta', () => {
    expect(encodeKeyChoice({ tonic: 'Eb', mode: 'major' })).toBe('Eb:major')
    expect(decodeKeyChoice('Eb:major')).toEqual({ tonic: 'Eb', mode: 'major' })
  })

  it('rechaza tonalidades sin armadura real o mal escritas', () => {
    expect(decodeKeyChoice('G#:major')).toBeNull()
    expect(decodeKeyChoice('C:dorian')).toBeNull()
    expect(decodeKeyChoice('nope')).toBeNull()
  })
})
