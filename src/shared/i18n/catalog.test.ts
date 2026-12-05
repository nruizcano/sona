import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  type CatalogShape,
  checkCatalogParity,
  flattenCatalog,
  placeholdersOf,
  pluralCategoriesOf,
  splitPluralKey
} from './catalog'

const es = {
  common: {
    save: 'Guardar',
    version: 'Versión {{version}}',
    bars_one: '{{count, number}} compás',
    bars_many: '{{count, number}} de compases',
    bars_other: '{{count, number}} compases'
  },
  errors: { budget: 'Superarías tu límite de {{limit}} ({{- spent}} gastado)' }
} as const

const enGB = {
  common: {
    save: 'Save',
    version: 'Version {{version}}',
    bars_one: '{{count, number}} bar',
    bars_other: '{{count, number}} bars'
  },
  errors: { budget: 'You would exceed your {{limit}} limit ({{spent}} spent)' }
} as const

/** Copia de `obj` sin la clave `key`. */
function omit<T extends object, K extends keyof T>(obj: T, key: K): Omit<T, K> {
  const copy: Partial<T> = { ...obj }
  delete copy[key]
  return copy as Omit<T, K>
}

describe('checkCatalogParity (ADR 0012 D5)', () => {
  it('catálogos correctos → sin problemas', () => {
    expect(checkCatalogParity({ es, 'en-GB': enGB }, 'es')).toEqual([])
  })

  it('catálogos vacíos → sin problemas', () => {
    expect(checkCatalogParity({ es: {}, 'en-GB': {} }, 'es')).toEqual([])
  })

  it('detecta claves que faltan y que sobran', () => {
    const rest = omit(enGB.common, 'save')
    const issues = checkCatalogParity(
      { es, 'en-GB': { ...enGB, common: { ...rest, extra: 'Extra' } } },
      'es'
    )
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ locale: 'en-GB', key: 'common.save', kind: 'missingKey' }),
        expect.objectContaining({ locale: 'en-GB', key: 'common.extra', kind: 'extraKey' })
      ])
    )
    expect(issues).toHaveLength(2)
  })

  it('detecta placeholders distintos (por nombre, sin contar el formato)', () => {
    const issues = checkCatalogParity(
      { es, 'en-GB': { ...enGB, common: { ...enGB.common, version: 'Version {{versión}}' } } },
      'es'
    )
    expect(issues).toEqual([
      expect.objectContaining({ key: 'common.version', kind: 'placeholderMismatch' })
    ])
  })

  it('el formato del placeholder no cuenta', () => {
    const issues = checkCatalogParity(
      { es, 'en-GB': { ...enGB, errors: { budget: '{{limit, currency}} {{ spent }}' } } },
      'es'
    )
    expect(issues).toEqual([])
  })

  it('en los plurales compara los placeholders de todas las formas juntas', () => {
    const esOne = {
      n_one: 'un compás',
      n_many: '{{count, number}} de compases',
      n_other: '{{count}}'
    }
    const enOne = { n_one: 'one bar', n_other: '{{count, number}} bars' }
    expect(checkCatalogParity({ es: esOne, 'en-GB': enOne }, 'es')).toEqual([])
  })

  it('exige la forma many en español (falla si se quita bars_many)', () => {
    const common = omit(es.common, 'bars_many')
    const issues = checkCatalogParity({ es: { ...es, common }, 'en-GB': enGB }, 'es')
    expect(issues).toEqual([
      expect.objectContaining({ locale: 'es', key: 'common.bars', kind: 'pluralCategories' })
    ])
  })

  it('no admite formas de plural que el idioma no tiene', () => {
    const issues = checkCatalogParity(
      { es, 'en-GB': { ...enGB, common: { ...enGB.common, bars_many: 'bars' } } },
      'es'
    )
    expect(issues).toEqual([
      expect.objectContaining({ locale: 'en-GB', key: 'common.bars', kind: 'pluralCategories' })
    ])
  })

  it('detecta una clave con y sin sufijo de plural', () => {
    const issues = checkCatalogParity(
      { es: { ...es, common: { ...es.common, bars: 'compases' } }, 'en-GB': enGB },
      'es'
    )
    expect(issues).toContainEqual(
      expect.objectContaining({ locale: 'es', key: 'common.bars', kind: 'mixedPlural' })
    )
  })

  it('detecta textos vacíos y hojas que no son texto', () => {
    const issues = checkCatalogParity(
      {
        es: { a: ' ', b: 'B', c: 'C' },
        'en-GB': { a: 'A', b: 3, c: ['C'] }
      },
      'es'
    )
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ locale: 'es', key: 'a', kind: 'emptyText' }),
        expect.objectContaining({ locale: 'en-GB', key: 'b', kind: 'invalidValue' }),
        expect.objectContaining({ locale: 'en-GB', key: 'c', kind: 'invalidValue' })
      ])
    )
  })

  it('lanza si falta el catálogo de referencia', () => {
    expect(() => checkCatalogParity({ 'en-GB': enGB }, 'es')).toThrow(/referencia/)
  })
})

describe('CatalogShape (tipos; fallan en el typecheck)', () => {
  type Shape = CatalogShape<typeof es>

  it('acepta un catálogo con las mismas claves y sus propias formas de plural', () => {
    const ok = enGB satisfies Shape
    expect(ok).toBe(enGB)
  })

  it('rechaza claves que faltan, claves de más y hojas que no son texto', () => {
    const withoutSave = omit(enGB.common, 'save')
    // @ts-expect-error falta common.save
    const missing = { ...enGB, common: withoutSave } satisfies Shape
    const extra = {
      ...enGB,
      // @ts-expect-error common.extra no existe en es
      common: { ...enGB.common, extra: 'Extra' }
    } satisfies Shape
    const notText = {
      ...enGB,
      // @ts-expect-error las hojas son texto
      common: { ...enGB.common, save: 1 }
    } satisfies Shape
    expect([missing, extra, notText]).toHaveLength(3)
  })

  it('solo admite formas de plural de claves que tienen plural en es', () => {
    const shape = {
      ...enGB,
      // @ts-expect-error save no es una clave con plural
      common: { ...enGB.common, save_one: 'Save' }
    } satisfies Shape
    expectTypeOf(shape.common.bars_one).toEqualTypeOf<'{{count, number}} bar'>()
  })
})

describe('utilidades de catálogo', () => {
  it('flattenCatalog aplana con puntos y respeta el orden', () => {
    expect(flattenCatalog({ a: 'A', b: { c: 'C', d: { e: 'E' } } })).toEqual([
      ['a', 'A'],
      ['b.c', 'C'],
      ['b.d.e', 'E']
    ])
  })

  it('placeholdersOf devuelve los nombres sin formato ni repeticiones', () => {
    expect(placeholdersOf('{{b}} {{a, number}} {{- c}} {{ b }} sin {llaves}')).toEqual([
      'a',
      'b',
      'c'
    ])
    expect(placeholdersOf('Sin placeholders')).toEqual([])
  })

  it('splitPluralKey separa solo los sufijos CLDR', () => {
    expect(splitPluralKey('bars_many')).toEqual({ base: 'bars', category: 'many' })
    expect(splitPluralKey('save_button')).toEqual({ base: 'save_button', category: null })
    expect(splitPluralKey('_one')).toEqual({ base: '_one', category: null })
  })

  it('pluralCategoriesOf usa Intl.PluralRules (es tiene many)', () => {
    expect(pluralCategoriesOf('es')).toEqual(['one', 'many', 'other'])
    expect(pluralCategoriesOf('en-GB')).toEqual(['one', 'other'])
  })
})
