import type { IpcError, IpcErrorCode } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'

/**
 * Error del renderer que representa un sobre IPC con `ok: false` (ADR 0008 D7).
 *
 * Solo existe en el renderer: los errores viajan por IPC como valores (el sobre)
 * y aquí se convierten en excepción para los flujos que prefieran `try`/`catch`.
 * El `message` es técnico (log y DevTools): **nunca** se muestra en la interfaz;
 * para eso está `getErrorMessage()` de `errorMessages.ts`.
 */
export class IpcRequestError<E extends IpcErrorCode = IpcErrorCode> extends Error {
  override readonly name = 'IpcRequestError'
  /** Error original del sobre, discriminado por `code`. */
  readonly error: IpcError<E>
  readonly code: E
  readonly details: IpcError<E>['details']

  constructor(error: IpcError<E>) {
    super(error.message)
    this.error = error
    this.code = error.code
    this.details = error.details
  }
}

/** Comprueba si un valor capturado es un `IpcRequestError`. */
export function isIpcRequestError(value: unknown): value is IpcRequestError {
  return value instanceof IpcRequestError
}

/**
 * Devuelve el valor de un sobre correcto o lanza `IpcRequestError` con el error.
 *
 * ```ts
 * const version = unwrap(await window.sona.app.getVersion())
 * ```
 */
export function unwrap<T, E extends IpcErrorCode>(result: IpcResult<T, E>): T {
  if (result.ok) return result.value
  throw new IpcRequestError<E>(result.error)
}
