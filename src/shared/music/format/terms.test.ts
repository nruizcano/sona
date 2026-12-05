import { describe, expect, it } from 'vitest'
import { checkCatalogParity, flattenCatalog } from '../../i18n/catalog'
import { findForbiddenEnUs } from '../../i18n/forbiddenEnUs'
import { SOURCE_LOCALE, SUPPORTED_LOCALES } from '../../i18n/locales'
import { MUSIC_TERMS, fill } from './terms'

describe('tablas de términos del formateador (ADR 0012 D8 y D5)', () => {
  it('hay una tabla por idioma', () => {
    expect(Object.keys(MUSIC_TERMS).sort()).toEqual([...SUPPORTED_LOCALES].sort())
  })

  it('paridad: mismas claves, placeholders y formas de plural de cada idioma', () => {
    expect(checkCatalogParity(MUSIC_TERMS, SOURCE_LOCALE)).toEqual([])
  })

  it('en-GB no usa ortografía ni términos del inglés americano (D11)', () => {
    const problems = flattenCatalog(MUSIC_TERMS['en-GB']).flatMap(([key, text]) =>
      typeof text === 'string'
        ? findForbiddenEnUs(text).map((found) => `${key}: "${found.match}" → ${found.hint}`)
        : []
    )
    expect(problems).toEqual([])
  })
})

describe('fill', () => {
  it('rellena los placeholders', () => {
    expect(fill('{{a}} y {{ b }}', { a: '1', b: '2' })).toBe('1 y 2')
  })

  it('lanza si falta un valor', () => {
    expect(() => fill('{{a}}', {})).toThrow('{{a}}')
  })
})
