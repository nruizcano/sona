import { describe, expect, it } from 'vitest'
import { CreateCoverInputSchema, normalizeForSearch } from './song'
import { KeySignatureInputSchema, keyFifths } from './songFacts'

describe('normalizeForSearch', () => {
  it.each([
    ['Canción de Cuna', 'cancion de cuna'],
    ['  Ñandú   Café ', 'nandu cafe'],
    ['Björk', 'bjork'],
    ['Ça Ira', 'ca ira'],
    ['AC/DC', 'ac/dc']
  ])('%j → %j', (text, expected) => {
    expect(normalizeForSearch(text)).toBe(expected)
  })
})

describe('CreateCoverInputSchema', () => {
  it('recorta el título y el artista', () => {
    const parsed = CreateCoverInputSchema.parse({ title: '  Clair de lune ', artist: ' Debussy' })
    expect(parsed).toEqual({ title: 'Clair de lune', artist: 'Debussy' })
  })

  it('los errores no incluyen el texto recibido', () => {
    const result = CreateCoverInputSchema.safeParse({ title: 'Secreto\n', artist: '' })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result.error?.issues)).not.toContain('Secreto')
  })
})

describe('keyFifths', () => {
  it.each([
    ['C', 'major', 0],
    ['A', 'minor', 0],
    ['Eb', 'major', -3],
    ['C#', 'minor', 4],
    ['F#', 'major', 6],
    ['Cb', 'major', -7],
    ['A#', 'minor', 7],
    ['G#', 'major', 8],
    ['Cbb', 'major', -14]
  ] as const)('%s %s → %i', (tonic, mode, fifths) => {
    expect(keyFifths(tonic, mode)).toBe(fifths)
  })

  it('devuelve null si la tónica no es válida', () => {
    expect(keyFifths('Do', 'major')).toBeNull()
    expect(keyFifths('', 'major')).toBeNull()
  })
})

describe('KeySignatureInputSchema', () => {
  it('acepta las 30 tonalidades mayores y menores con armadura real', () => {
    const tonics = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].flatMap((step) =>
      ['', '#', 'b'].map((accidental) => step + accidental)
    )
    const valid = tonics.flatMap((tonic) =>
      (['major', 'minor'] as const).filter(
        (mode) => KeySignatureInputSchema.safeParse({ tonic, mode }).success
      )
    )
    expect(valid).toHaveLength(30)
  })
})
