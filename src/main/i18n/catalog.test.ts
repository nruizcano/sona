import { describe, expect, it } from 'vitest'
import { checkCatalogParity, flattenCatalog } from '@shared/i18n/catalog'
import { findForbiddenEnUs } from '@shared/i18n/forbiddenEnUs'
import { SOURCE_LOCALE, SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { MAIN_DEFAULT_NS, MAIN_RESOURCES, createMainI18n } from './index'

describe('catálogos de main (ADR 0012 D5)', () => {
  it('hay un catálogo por idioma', () => {
    expect(Object.keys(MAIN_RESOURCES).sort()).toEqual([...SUPPORTED_LOCALES].sort())
  })

  it('paridad: mismas claves, placeholders y formas de plural de cada idioma', () => {
    expect(checkCatalogParity(MAIN_RESOURCES, SOURCE_LOCALE)).toEqual([])
  })

  it('en-GB no usa ortografía ni términos del inglés americano (D11)', () => {
    const problems = flattenCatalog(MAIN_RESOURCES['en-GB']).flatMap(([key, text]) =>
      typeof text === 'string'
        ? findForbiddenEnUs(text).map((found) => `${key}: "${found.match}" → ${found.hint}`)
        : []
    )
    expect(problems).toEqual([])
  })
})

describe('createMainI18n', () => {
  it.each(SUPPORTED_LOCALES)('crea una instancia nueva e inicializada en %s', (locale) => {
    const a = createMainI18n(locale)
    const b = createMainI18n(locale)
    expect(a).not.toBe(b)
    expect(a.isInitialized).toBe(true)
    expect(a.language).toBe(locale)
    expect(a.options.defaultNS).toBe(MAIN_DEFAULT_NS)
  })

  it('cambiar el idioma de una instancia no afecta a otra', async () => {
    const a = createMainI18n('es')
    const b = createMainI18n('es')
    await a.changeLanguage('en-GB')
    expect(a.language).toBe('en-GB')
    expect(b.language).toBe('es')
  })
})
