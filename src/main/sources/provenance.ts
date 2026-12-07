/**
 * Procedencia de cada dato que devuelven las fuentes externas (ADR 0001 D5,
 * ADR 0002 D1 `song_field_values`): fuente, URL del recurso (atribución) y
 * fecha en que se obtuvo de la fuente.
 */
import type { SOURCE_NAMES } from '../db/schema'

/** Fuentes externas (las de `song_field_values.source_name` menos Claude). */
// `satisfies`: si una fuente no es un `source_name` válido, no compila.
export const EXTERNAL_SOURCE_NAMES = [
  'MusicBrainz',
  'GetSongBPM',
  'LRCLIB',
  'Wikipedia'
] as const satisfies readonly (typeof SOURCE_NAMES)[number][]
export type ExternalSourceName = (typeof EXTERNAL_SOURCE_NAMES)[number]

/** Licencia de los textos de Wikipedia: hay que citarla junto a la URL de la página. */
export const WIKIPEDIA_LICENSE = {
  name: 'CC BY-SA 4.0',
  url: 'https://creativecommons.org/licenses/by-sa/4.0/'
} as const

export interface SourceProvenance {
  sourceName: ExternalSourceName
  /** Página pública del recurso (nunca la URL de la API con parámetros ni claves). */
  sourceUrl: string
  /**
   * Fecha (ISO 8601 UTC) en que se obtuvo el dato **de la fuente**. Si sale de
   * la caché, es la fecha de la petición original, no la de la lectura.
   */
  fetchedAt: string
}

/** Un dato con su procedencia. */
export interface Sourced<T> {
  value: T
  provenance: SourceProvenance
}

/** Parámetros de URL que podrían llevar una clave y nunca se guardan. */
const SECRET_PARAMS = ['api_key', 'apikey', 'key', 'token', 'access_token']

/**
 * URL lista para guardarse como procedencia: solo `https`, sin credenciales
 * (`user:pass@`) y sin parámetros que puedan llevar una clave. `undefined` si
 * no es una URL `https` válida.
 */
export function sanitizeSourceUrl(raw: string): string | undefined {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:') return undefined
  url.username = ''
  url.password = ''
  for (const name of [...url.searchParams.keys()]) {
    if (SECRET_PARAMS.includes(name.toLowerCase())) url.searchParams.delete(name)
  }
  return url.toString()
}
