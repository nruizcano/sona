import { describe, expect, it } from 'vitest'
import {
  DEFAULT_I18N_PREFERENCES,
  FALLBACK_LOCALE,
  LOCALE_PREFERENCES,
  SOURCE_LOCALE,
  SUPPORTED_LOCALES,
  isLocale,
  localeFromLanguageTag,
  resolveLocale
} from './locales'

describe('resolveLocale (ADR 0012 D2)', () => {
  it.each([
    [['es-ES', 'en-GB'], 'es'],
    [['en-US'], 'en-GB'],
    [['de-DE', 'en-GB'], 'en-GB'],
    [['de-DE'], FALLBACK_LOCALE],
    [['es-419'], 'es'],
    [[], FALLBACK_LOCALE],
    [['es-MX', 'en-US'], 'es'],
    [['en-IE', 'es-ES'], 'en-GB'],
    [['fr-FR', 'es-ES', 'en-GB'], 'es']
  ] as const)('sistema %j → %s', (systemLanguages, expected) => {
    expect(resolveLocale('system', systemLanguages)).toBe(expected)
  })

  it('una preferencia fija manda sobre el sistema', () => {
    expect(resolveLocale('en-GB', ['es-ES'])).toBe('en-GB')
    expect(resolveLocale('es', ['en-US'])).toBe('es')
    expect(resolveLocale('es', [])).toBe('es')
  })

  it('el idioma por defecto es inglés británico (respuesta 1 de la autora)', () => {
    expect(FALLBACK_LOCALE).toBe('en-GB')
  })
})

describe('localeFromLanguageTag', () => {
  it.each([
    ['es', 'es'],
    ['ES-es', 'es'],
    ['es_ES', 'es'],
    ['en', 'en-GB'],
    ['en-US', 'en-GB'],
    ['eu-ES', null], // euskera en España: no es español
    ['ca-ES', null],
    ['', null],
    ['  ', null]
  ] as const)('%j → %j', (tag, expected) => {
    expect(localeFromLanguageTag(tag)).toBe(expected)
  })
})

describe('constantes de idioma', () => {
  it('el catálogo de referencia es español y está entre los idiomas', () => {
    expect(SOURCE_LOCALE).toBe('es')
    expect(SUPPORTED_LOCALES).toContain(SOURCE_LOCALE)
    expect(SUPPORTED_LOCALES).toContain(FALLBACK_LOCALE)
  })

  it('las preferencias son "system" más cada idioma', () => {
    expect(LOCALE_PREFERENCES).toEqual(['system', 'es', 'en-GB'])
  })

  it('valores por defecto de la tabla de preferencias', () => {
    expect(DEFAULT_I18N_PREFERENCES).toEqual({
      localePreference: 'system',
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
  })

  it('isLocale reconoce solo los idiomas de la interfaz', () => {
    expect(isLocale('es')).toBe(true)
    expect(isLocale('en-GB')).toBe(true)
    expect(isLocale('en')).toBe(false)
    expect(isLocale('system')).toBe(false)
    expect(isLocale(1)).toBe(false)
  })
})
