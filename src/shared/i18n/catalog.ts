/**
 * Comprobaciones de los catálogos de textos (ADR 0012 D5). Código puro: lo
 * usan los tests de paridad del renderer (`src/renderer/src/i18n/`), de `main`
 * (`src/main/i18n/`) y de las tablas del formateador musical.
 *
 * Un catálogo es un objeto anidado cuyas hojas son textos con el formato de
 * i18next: placeholders `{{nombre}}` o `{{nombre, formato}}` y plurales con
 * sufijos CLDR (`clave_one`, `clave_many`, `clave_other`).
 */
import type { Locale } from './locales'

/** Objeto anidado de textos. */
export interface Catalog {
  readonly [key: string]: string | Catalog
}

/** Categorías de plural de CLDR, en el orden de `Intl.PluralRules`. */
export const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'] as const
export type PluralCategory = (typeof PLURAL_CATEGORIES)[number]

type PluralKey = `${string}_${PluralCategory}`

/** Claves base de las claves con plural de un nivel: `bars_one` → `bars`. */
type PluralBases<T> = {
  [K in keyof T]: K extends `${infer Base}_${PluralCategory}` ? Base : never
}[keyof T]

/**
 * Forma que debe cumplir el catálogo de otro idioma a partir del de referencia
 * (ADR 0012 D5): `export const enGB = { … } as const satisfies CatalogShape<typeof es>`.
 *
 * - Las claves sin plural son obligatorias y no se admiten claves de más: si a
 *   `en-GB` le falta o le sobra una, no compila.
 * - Las formas de plural son libres (`bars_one`, `bars_other`…), porque cada
 *   idioma tiene las suyas: las comprueba `checkCatalogParity` con
 *   `Intl.PluralRules`.
 * - Las hojas son `string` (el texto de cada idioma es distinto).
 */
export type CatalogShape<T> = {
  readonly [K in keyof T as K extends PluralKey ? never : K]: T[K] extends string
    ? string
    : CatalogShape<T[K]>
} & {
  readonly [K in `${PluralBases<T> & string}_${PluralCategory}`]?: string
}

const PLURAL_SUFFIX = new RegExp(`^(.+)_(${PLURAL_CATEGORIES.join('|')})$`)

/** `{{name}}`, `{{ name }}`, `{{count, number}}` y `{{- name}}` (sin escapar). */
const PLACEHOLDER = /\{\{\s*-?\s*([^,}\s]+)\s*(?:,[^}]*)?\}\}/g

/**
 * Aplana un catálogo a pares `clave con puntos → texto`, en orden de
 * declaración. Las hojas que no son texto se devuelven tal cual (para que
 * `checkCatalogParity` pueda señalarlas).
 */
export function flattenCatalog(catalog: unknown, prefix = ''): [key: string, value: unknown][] {
  if (typeof catalog !== 'object' || catalog === null || Array.isArray(catalog)) {
    return [[prefix, catalog]]
  }
  return Object.entries(catalog).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? flattenCatalog(value, path)
      : [[path, value] as [string, unknown]]
  })
}

/** Nombres de los placeholders de un texto, sin el formato y sin repetir, ordenados. */
export function placeholdersOf(text: string): string[] {
  const names = new Set<string>()
  for (const match of text.matchAll(PLACEHOLDER)) {
    if (match[1]) names.add(match[1])
  }
  return [...names].sort()
}

/** Separa el sufijo de plural: `bars_many` → `{ base: 'bars', category: 'many' }`. */
export function splitPluralKey(key: string): { base: string; category: PluralCategory | null } {
  const match = PLURAL_SUFFIX.exec(key)
  if (!match?.[1] || !match[2]) return { base: key, category: null }
  return { base: match[1], category: match[2] as PluralCategory }
}

/** Categorías de plural que necesita un idioma, según `Intl.PluralRules`. */
export function pluralCategoriesOf(locale: string): PluralCategory[] {
  const categories = new Intl.PluralRules(locale).resolvedOptions()
    .pluralCategories as readonly string[]
  return PLURAL_CATEGORIES.filter((category) => categories.includes(category))
}

export type CatalogIssueKind =
  /** La clave está en el catálogo de referencia y falta en este. */
  | 'missingKey'
  /** La clave está en este catálogo y no en el de referencia. */
  | 'extraKey'
  /** Los placeholders no coinciden con los del catálogo de referencia. */
  | 'placeholderMismatch'
  /** Las formas de plural no son las que pide `Intl.PluralRules` para el idioma. */
  | 'pluralCategories'
  /** La misma clave aparece con y sin sufijo de plural. */
  | 'mixedPlural'
  /** Texto vacío o solo con espacios. */
  | 'emptyText'
  /** Una hoja que no es un texto (número, array, `null`…). */
  | 'invalidValue'

export interface CatalogIssue {
  locale: string
  /** Clave base con puntos (sin el sufijo de plural, salvo en `emptyText` e `invalidValue`). */
  key: string
  kind: CatalogIssueKind
  /** Explicación para el mensaje del test. */
  detail: string
}

interface BaseEntry {
  /** Formas de plural presentes (vacío si la clave no es plural). */
  categories: Set<PluralCategory>
  /** `true` si aparece también sin sufijo de plural. */
  plain: boolean
  /** Placeholders de todas las formas juntas. */
  placeholders: Set<string>
}

function analyse(locale: string, catalog: unknown, issues: CatalogIssue[]): Map<string, BaseEntry> {
  const entries = new Map<string, BaseEntry>()
  for (const [key, value] of flattenCatalog(catalog)) {
    if (typeof value !== 'string') {
      issues.push({ locale, key, kind: 'invalidValue', detail: `valor de tipo ${typeof value}` })
      continue
    }
    if (value.trim() === '') {
      issues.push({ locale, key, kind: 'emptyText', detail: 'texto vacío' })
    }
    const { base, category } = splitPluralKey(key)
    const entry = entries.get(base) ?? {
      categories: new Set(),
      plain: false,
      placeholders: new Set()
    }
    if (category) entry.categories.add(category)
    else entry.plain = true
    for (const name of placeholdersOf(value)) entry.placeholders.add(name)
    entries.set(base, entry)
  }
  return entries
}

const sorted = (values: Iterable<string>): string[] => [...values].sort()
const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index])

/**
 * Compara los catálogos de todos los idiomas con el de referencia y devuelve
 * los problemas (vacío si todo está bien):
 *
 * - las mismas claves base en todos los idiomas;
 * - los mismos placeholders en cada clave, por nombre y sin contar el formato
 *   (en los plurales se comparan todas las formas juntas, porque `_one` puede
 *   no llevar `{{count}}`);
 * - en las claves con plural, exactamente las categorías de
 *   `Intl.PluralRules(locale)` (`es`: one, many, other; `en-GB`: one, other);
 * - ningún texto vacío ni hoja que no sea texto.
 */
export function checkCatalogParity(
  catalogs: Readonly<Partial<Record<Locale, unknown>>>,
  sourceLocale: Locale
): CatalogIssue[] {
  const all: Readonly<Record<string, unknown>> = catalogs
  if (!(sourceLocale in all)) {
    throw new Error(`checkCatalogParity: falta el catálogo de referencia "${sourceLocale}"`)
  }
  const issues: CatalogIssue[] = []
  const analysed = new Map<string, Map<string, BaseEntry>>()
  for (const [locale, catalog] of Object.entries(all)) {
    analysed.set(locale, analyse(locale, catalog, issues))
  }
  const source = analysed.get(sourceLocale) ?? new Map<string, BaseEntry>()

  for (const [locale, entries] of analysed) {
    const required = pluralCategoriesOf(locale)

    for (const [key, entry] of entries) {
      if (entry.categories.size > 0 && entry.plain) {
        issues.push({
          locale,
          key,
          kind: 'mixedPlural',
          detail: 'clave con y sin sufijo de plural'
        })
      }
      if (entry.categories.size > 0) {
        const present = PLURAL_CATEGORIES.filter((category) => entry.categories.has(category))
        if (!sameList(present, required)) {
          issues.push({
            locale,
            key,
            kind: 'pluralCategories',
            detail: `tiene [${present.join(', ')}] y ${locale} necesita [${required.join(', ')}]`
          })
        }
      }
      if (locale === sourceLocale) continue

      const reference = source.get(key)
      if (!reference) {
        issues.push({ locale, key, kind: 'extraKey', detail: `no existe en ${sourceLocale}` })
        continue
      }
      const expected = sorted(reference.placeholders)
      const actual = sorted(entry.placeholders)
      if (!sameList(actual, expected)) {
        issues.push({
          locale,
          key,
          kind: 'placeholderMismatch',
          detail: `tiene {${actual.join(', ')}} y ${sourceLocale} tiene {${expected.join(', ')}}`
        })
      }
    }

    if (locale === sourceLocale) continue
    for (const key of source.keys()) {
      if (!entries.has(key)) {
        issues.push({ locale, key, kind: 'missingKey', detail: `existe en ${sourceLocale}` })
      }
    }
  }
  return issues
}
