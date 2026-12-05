import { describe, expect, it } from 'vitest'
import { flattenCatalog } from '@shared/i18n/catalog'
import { findForbiddenEnUs } from '@shared/i18n/forbiddenEnUs'
import { RESOURCES } from './index'

describe('ortografía británica de los catálogos en-GB (ADR 0012 D11)', () => {
  it('ningún texto usa ortografía ni términos del inglés americano', () => {
    const problems = flattenCatalog(RESOURCES['en-GB']).flatMap(([key, text]) =>
      typeof text === 'string'
        ? findForbiddenEnUs(text).map((found) => `${key}: "${found.match}" → ${found.hint}`)
        : []
    )
    expect(problems).toEqual([])
  })
})
