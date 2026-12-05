import type { CatalogShape } from '../../../i18n/catalog'
import type { Locale } from '../../../i18n/locales'
import { enGB } from './en-GB'
import { es } from './es'

/** Forma común de las tablas de términos de todos los idiomas. */
export type MusicTerms = CatalogShape<typeof es>

/** Tablas de términos por idioma (ADR 0012 D8: `terms/es.ts`, `terms/en-GB.ts`). */
export const MUSIC_TERMS: Readonly<Record<Locale, MusicTerms>> = { es, 'en-GB': enGB }

/** Rutas con puntos de las hojas de un objeto: `{ a: { b: 'x' } }` → `'a.b'`. */
type LeafPaths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafPaths<T[K], `${Prefix}${K}.`>
}[keyof T & string]

/**
 * Identificador de un término suelto (técnicas, patrones, pedal, silencios…):
 * `'technique.alberti'`, `'pedal.withPedal'`, `'rest.wholeBar'`.
 */
export type MusicTermId = LeafPaths<typeof es.terms>

/**
 * Rellena los placeholders `{{nombre}}` de un texto de las tablas. Lanza si
 * falta un valor (es un error de programación, no un dato de la usuaria).
 */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (_match, name: string) => {
    const value = values[name]
    if (value === undefined) throw new Error(`fill: falta el valor de {{${name}}}`)
    return value
  })
}

/** Busca un término por su identificador con puntos. */
export function lookupTerm(terms: MusicTerms, id: string): string {
  let node: unknown = terms.terms
  for (const part of id.split('.')) {
    node =
      typeof node === 'object' && node !== null
        ? (node as Record<string, unknown>)[part]
        : undefined
  }
  if (typeof node !== 'string') throw new Error(`Término musical desconocido: ${id}`)
  return node
}
