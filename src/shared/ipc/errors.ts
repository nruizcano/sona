/**
 * Códigos de error del contrato IPC (ADR 0008 D2 y D7). Sin zod: el preload
 * puede importar sus tipos.
 *
 * `main` envía solo un código (y `details` si el código los necesita); el texto
 * que ve la usuaria lo decide `front` a partir del código. El `message` es
 * técnico (log y DevTools) y nunca se muestra tal cual.
 */
export const IPC_ERROR_CODES = [
  // Cualquier canal puede devolverlos (los añade `dispatch`, no se declaran):
  'INVALID_INPUT', // la entrada no cumple el esquema: es un bug del renderer
  'INTERNAL', // excepción no prevista en main (queda en el log)
  // Comunes:
  'NOT_FOUND',
  'CONFLICT', // p. ej. baseRevision distinta (ADR 0002 D5)
  'CANCELLED', // operación cancelada (ADR 0008 D6)
  // IA (ADR 0006 D1 y D10):
  'NO_API_KEY',
  'INVALID_API_KEY',
  'BUDGET_EXCEEDED',
  'CONFIRMATION_REQUIRED',
  'CREDIT_EXHAUSTED',
  'PROVIDER_LIMIT',
  // IA en la ficha (SONA-38). Las tres primeras se han cobrado y no guardan nada:
  'AI_SONG_UNKNOWN', // la IA dice que no conoce la canción o no ha dado ningún dato válido
  'AI_NO_SOURCES', // hay texto de contexto, pero ninguno con una fuente comprobada
  'AI_RESPONSE_UNUSABLE', // rechazo, respuesta cortada o ilegible (details.reason)
  'AI_NOT_APPLICABLE', // composición propia, rellenar un cover que viene de MusicBrainz o pedir datos que no faltan
  // Secretos (SONA-29): `safeStorage` no puede cifrar ni descifrar, así que la
  // clave no se guarda ni se lee.
  'ENCRYPTION_UNAVAILABLE',
  // Servicios externos (Anthropic en SONA-29; también las fuentes de datos de
  // canciones cuando tengan canal). Mismos nombres que `SourceError` en main.
  'NETWORK_ERROR', // sin conexión o tiempo de espera agotado
  'SERVICE_UNAVAILABLE', // el servicio falla (5xx, sobrecarga) o responde algo inesperado
  'RATE_LIMITED', // demasiadas peticiones seguidas (429)
  // Canciones (SONA-28, H-020 CA3): ya hay una canción con ese MBID en la
  // librería; no se crea otra (details.songId, para abrir su ficha).
  'SONG_ALREADY_EXISTS',
  // Partitura guardada que esta versión no puede abrir (SONA-60, ADR 0002). No se toca:
  'SCORE_NEWER_VERSION', // la guardó una versión más nueva de Sona
  'SCORE_UNREADABLE', // no cumple el esquema
  // Ficheros y copias de seguridad (SONA-41, ADR 0017 D5):
  'BACKUP_INVALID', // la copia no abre, no es SQLite, no pasa quick_check o no tiene tabla de migraciones
  'BACKUP_NEWER_VERSION', // la copia es de una versión más nueva de Sona
  'DISK_FULL', // no hay espacio libre suficiente (details.requiredMb)
  'FILE_ACCESS_DENIED', // EACCES, EPERM, EBUSY u otro error de fs al leer o escribir
  'OPEN_FOLDER_FAILED', // el sistema no pudo abrir la carpeta (shell.openPath)
  'RESTORE_ALREADY_PENDING' // ya se aceptó una restauración y Sona se está reiniciando
] as const

/** Por qué una respuesta de la IA, ya cobrada, no sirve (`AiResponseFailure` en main). */
export const AI_RESPONSE_FAILURES = [
  'refusal', // el modelo rechaza la petición
  'max_tokens', // respuesta cortada
  'context_window_exceeded',
  'incomplete', // la búsqueda web no ha terminado
  'unexpected_stop',
  'invalid_output' // no tiene el formato pedido
] as const
export type AiResponseFailureReason = (typeof AI_RESPONSE_FAILURES)[number]

export type IpcErrorCode = (typeof IPC_ERROR_CODES)[number]

/** Errores que `dispatch` puede devolver en cualquier canal. */
export type IpcGenericErrorCode = 'INVALID_INPUT' | 'INTERNAL'

/** Un problema de validación. Nunca incluye el valor recibido. */
export interface IpcValidationIssue {
  /** Ruta del campo, con puntos (`document.measures.3`). Vacía si es la entrada entera. */
  path: string
  /** Código de zod (`invalid_type`, `unrecognized_keys`…) o propio (`too_many_arguments`). */
  code: string
}

/** Datos extra de los códigos que los necesitan. El resto no lleva `details`. */
export interface IpcErrorDetailsMap {
  INVALID_INPUT: { issues: IpcValidationIssue[] }
  CONFLICT: { currentRevision: number }
  /** Estimación de la acción cara (ADR 0006 D3 y D4), con su equivalente en euros (H-073 CA3). */
  CONFIRMATION_REQUIRED: {
    typicalUsd: number
    worstCaseUsd: number
    typicalEur: number
    worstCaseEur: number
  }
  AI_RESPONSE_UNUSABLE: { reason: AiResponseFailureReason }
  /** Id de la canción que ya tiene ese MBID (H-020 CA3). */
  SONG_ALREADY_EXISTS: { songId: string }
  /** MB libres que hacen falta (ADR 0017 D3 paso 3). */
  DISK_FULL: { requiredMb: number }
  /**
   * Límite mensual de Sona (H-073 CA4): gasto registrado del mes, límite y peor
   * caso de la acción bloqueada, en USD y en euros (con el tipo vigente).
   */
  BUDGET_EXCEEDED: {
    monthUsd: number
    monthEur: number
    limitEur: number
    limitUsd: number
    estimateUsd: number
    estimateEur: number
  }
}

/** Error tal como viaja por IPC. Discriminado por `code`. */
export type IpcError<E extends IpcErrorCode = IpcErrorCode> = {
  [K in E]: { code: K; message: string } & (K extends keyof IpcErrorDetailsMap
    ? { details: IpcErrorDetailsMap[K] }
    : { details?: never })
}[E]

/** Comprueba en tiempo de ejecución si un valor es un código de error conocido. */
export function isIpcErrorCode(value: unknown): value is IpcErrorCode {
  return typeof value === 'string' && (IPC_ERROR_CODES as readonly string[]).includes(value)
}
