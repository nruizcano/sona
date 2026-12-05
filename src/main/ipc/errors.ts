import type { IpcError, IpcErrorCode, IpcErrorDetailsMap } from '@shared/ipc/errors'

/** `details` es obligatorio solo para los códigos que los tienen. */
type DetailsArgs<E extends IpcErrorCode> = E extends keyof IpcErrorDetailsMap
  ? [details: IpcErrorDetailsMap[E]]
  : []

/**
 * Error esperable de un handler IPC (ADR 0008 D4). Los handlers lo **lanzan** y
 * `dispatch` lo convierte en `{ ok: false, error: { code, message, details } }`.
 *
 * El `message` es técnico (log y DevTools); nunca debe contener secretos ni
 * datos de la usuaria, porque llega al renderer.
 *
 * @example throw new AppError('CONFLICT', 'Revisión desactualizada', { currentRevision: 7 })
 */
export class AppError<E extends IpcErrorCode = IpcErrorCode> extends Error {
  readonly code: E
  readonly details: E extends keyof IpcErrorDetailsMap ? IpcErrorDetailsMap[E] : undefined

  constructor(code: E, message: string, ...[details]: DetailsArgs<E>) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details as this['details']
  }

  /** Forma del error tal como viaja por IPC (objeto plano, clonable). */
  toIpcError(): IpcError<E> {
    const error: { code: E; message: string; details?: unknown } = {
      code: this.code,
      message: this.message
    }
    if (this.details !== undefined) error.details = this.details
    return error as IpcError<E>
  }
}
