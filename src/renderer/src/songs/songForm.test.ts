import { describe, expect, it } from 'vitest'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import { CONTEXT_TEXT_MAX_LENGTH } from '@shared/domain/songSheet'
import {
  parseBeats,
  parseBeatType,
  parseBpm,
  parseYear,
  validateContextText,
  validateOptionalSongText,
  validateSongText
} from './songForm'

describe('validateSongText', () => {
  it('acepta un texto de 1 a SONG_TEXT_MAX_LENGTH caracteres', () => {
    expect(validateSongText('Yesterday')).toBeNull()
    expect(validateSongText('a'.repeat(SONG_TEXT_MAX_LENGTH))).toBeNull()
  })

  it('rechaza el vacío, lo demasiado largo y los caracteres de control', () => {
    expect(validateSongText('')).toBe('required')
    expect(validateSongText('a'.repeat(SONG_TEXT_MAX_LENGTH + 1))).toBe('tooLong')
    expect(validateSongText('Uno\tDos')).toBe('controlCharacters')
  })
})

describe('parseBeats', () => {
  it('enteros de 1 a 32', () => {
    expect(parseBeats('1')).toBe(1)
    expect(parseBeats(' 12 ')).toBe(12)
    expect(parseBeats('32')).toBe(32)
  })

  it.each(['', '0', '33', '3.5', '-4', 'cuatro'])('rechaza "%s"', (text) => {
    expect(parseBeats(text)).toBeNull()
  })
})

describe('parseBpm', () => {
  it('enteros de 20 a 400', () => {
    expect(parseBpm('20')).toBe(20)
    expect(parseBpm('90')).toBe(90)
    expect(parseBpm('400')).toBe(400)
  })

  it.each(['', '19', '401', '90,5', 'rápido'])('rechaza "%s"', (text) => {
    expect(parseBpm(text)).toBeNull()
  })
})

describe('parseBeatType', () => {
  it('solo los denominadores admitidos', () => {
    expect(parseBeatType('8')).toBe(8)
    expect(parseBeatType('3')).toBeNull()
  })
})

describe('corregir la ficha (SONA-36)', () => {
  it('validateOptionalSongText: vacío vale; los demás errores, como el título', () => {
    expect(validateOptionalSongText('')).toBeNull()
    expect(validateOptionalSongText('Help!')).toBeNull()
    expect(validateOptionalSongText('a'.repeat(SONG_TEXT_MAX_LENGTH + 1))).toBe('tooLong')
    expect(validateOptionalSongText('Help\t!')).toBe('controlCharacters')
  })

  it('parseYear: vacío es null; cuatro cifras de 1000 a 9999; lo demás, no válido', () => {
    expect(parseYear('  ')).toBeNull()
    expect(parseYear(' 1965 ')).toBe(1965)
    expect(parseYear('65')).toBeUndefined()
    expect(parseYear('0999')).toBeUndefined()
    expect(parseYear('19a5')).toBeUndefined()
    expect(parseYear('1965.5')).toBeUndefined()
  })

  it('validateContextText: obligatorio, con párrafos, sin otros caracteres de control', () => {
    expect(validateContextText('')).toBe('required')
    expect(validateContextText('Uno.\n\nDos.\r\n\tTres.')).toBeNull()
    expect(validateContextText('a'.repeat(CONTEXT_TEXT_MAX_LENGTH + 1))).toBe('tooLong')
    expect(validateContextText('Uno\u0007')).toBe('controlCharacters')
  })
})
