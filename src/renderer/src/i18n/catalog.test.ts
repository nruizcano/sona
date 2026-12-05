import { describe, expect, it } from 'vitest'
import { checkCatalogParity } from '@shared/i18n/catalog'
import { SOURCE_LOCALE, SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { RESOURCES } from './index'

describe('catálogos del renderer (ADR 0012 D5)', () => {
  it('hay un catálogo por idioma, con los mismos namespaces', () => {
    expect(Object.keys(RESOURCES).sort()).toEqual([...SUPPORTED_LOCALES].sort())
    expect(Object.keys(RESOURCES['en-GB']).sort()).toEqual(Object.keys(RESOURCES.es).sort())
  })

  it('paridad: mismas claves, placeholders y formas de plural de cada idioma; sin textos vacíos', () => {
    expect(checkCatalogParity(RESOURCES, SOURCE_LOCALE)).toEqual([])
  })
})
