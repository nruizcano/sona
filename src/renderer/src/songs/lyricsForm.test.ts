import { describe, expect, it } from 'vitest'
import { LYRICS_TEXT_MAX_LENGTH } from '@shared/domain/songSheet'
import { LYRICS_WARNING_LENGTH, lyricsLength, validateLyricsText } from './lyricsForm'

describe('lyricsLength', () => {
  it('cuenta como main: CRLF y CR valen un salto y se recorta', () => {
    expect(lyricsLength('  a\r\nb\rc\n  ')).toBe(5)
    expect(lyricsLength('a\tb')).toBe(3)
  })
})

describe('validateLyricsText', () => {
  it('acepta saltos de línea de Windows y tabuladores (los normaliza main)', () => {
    expect(validateLyricsText('Yesterday\r\n\tAll my troubles')).toBeNull()
  })

  it('exige texto', () => {
    expect(validateLyricsText('')).toBe('required')
    expect(validateLyricsText(' \r\n\t ')).toBe('required')
  })

  it('admite hasta LYRICS_TEXT_MAX_LENGTH caracteres tras normalizar', () => {
    expect(validateLyricsText('a'.repeat(LYRICS_TEXT_MAX_LENGTH))).toBeNull()
    expect(validateLyricsText(`${'a\r\n'.repeat(LYRICS_TEXT_MAX_LENGTH / 2)}`)).toBeNull()
    expect(validateLyricsText('a'.repeat(LYRICS_TEXT_MAX_LENGTH + 1))).toBe('tooLong')
  })

  it('rechaza otros caracteres de control', () => {
    expect(validateLyricsText('a\u0000b')).toBe('controlCharacters')
    expect(validateLyricsText('a\u000bb')).toBe('controlCharacters')
  })

  it('avisa desde el 90 % del máximo', () => {
    expect(LYRICS_WARNING_LENGTH).toBe(45_000)
  })
})
