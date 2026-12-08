/**
 * Errores tipados de las fuentes externas de datos de canciones (ADR 0001 D5,
 * ADR 0006 D6, ADR 0008): MusicBrainz, GetSongBPM, LRCLIB y Wikipedia.
 *
 * Los clientes **lanzan** `SourceError`; quien combine las fuentes (servicio) lo
 * captura por fuente para que una que falla no bloquee a las demás. Los
 * handlers IPC traducen cada código a un `AppError` con `toSearchIpcErrorCode`.
 *
 * El `message` es técnico (log y DevTools) y **nunca** contiene la clave de una
 * API, la URL de la petición ni datos de la usuaria (título o artista buscados).
 */
import type { ExternalSourceName } from './provenance'

export const SOURCE_ERROR_CODES = [
  /** No hay conexión, se ha agotado el tiempo de espera o la petición no ha salido. */
  'NETWORK_ERROR',
  /** La fuente responde con un error del servidor (5xx) o rechaza el cliente. */
  'SERVICE_UNAVAILABLE',
  /** Límite de peticiones de la fuente (429; 503 en MusicBrainz). */
  'RATE_LIMITED',
  /** La fuente no tiene el dato pedido. */
  'NOT_FOUND',
  /** La respuesta no es JSON o no cumple el esquema esperado (zod). */
  'INVALID_RESPONSE',
  /** La fuente necesita clave y no hay ninguna guardada. No se llama a la red. */
  'NO_API_KEY',
  /** La fuente rechaza la clave guardada. */
  'INVALID_API_KEY'
] as const
export type SourceErrorCode = (typeof SOURCE_ERROR_CODES)[number]

export interface SourceErrorOptions {
  /** Espera que pide la fuente antes de reintentar (cabecera `Retry-After`), en ms. */
  retryAfterMs?: number
}

export class SourceError extends Error {
  readonly code: SourceErrorCode
  readonly source: ExternalSourceName
  readonly retryAfterMs: number | undefined

  constructor(
    code: SourceErrorCode,
    source: ExternalSourceName,
    message: string,
    options: SourceErrorOptions = {}
  ) {
    super(`${source}: ${message}`)
    this.name = 'SourceError'
    this.code = code
    this.source = source
    this.retryAfterMs = options.retryAfterMs
  }
}

export function isSourceError(error: unknown): error is SourceError {
  return error instanceof SourceError
}

/**
 * Convierte cualquier error en `SourceError`. Un error que no lo es (un bug de
 * un cliente) se convierte en `INVALID_RESPONSE` **sin** copiar su mensaje, por
 * si arrastrara datos de la petición.
 */
export function toSourceError(error: unknown, source: ExternalSourceName): SourceError {
  if (isSourceError(error)) return error
  return new SourceError('INVALID_RESPONSE', source, 'Error inesperado al procesar la respuesta')
}

/** Códigos del contrato IPC que puede devolver una búsqueda en una fuente sin clave. */
export type SearchIpcErrorCode = 'NETWORK_ERROR' | 'SERVICE_UNAVAILABLE' | 'RATE_LIMITED'

/**
 * Código IPC de un fallo de una fuente sin clave (MusicBrainz). Los de red y de
 * límite pasan igual; el resto (respuesta inesperada, recurso que no existe,
 * códigos de clave que no aplican) es, para la usuaria, «el servicio falla».
 */
export function toSearchIpcErrorCode(code: SourceErrorCode): SearchIpcErrorCode {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'RATE_LIMITED':
    case 'SERVICE_UNAVAILABLE':
      return code
    case 'NOT_FOUND':
    case 'INVALID_RESPONSE':
    case 'NO_API_KEY':
    case 'INVALID_API_KEY':
      return 'SERVICE_UNAVAILABLE'
  }
}
