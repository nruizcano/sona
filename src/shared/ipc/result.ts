import type { IpcError, IpcErrorCode } from './errors'

/**
 * Sobre de resultado de toda petición IPC (ADR 0008, opción A). Los errores
 * esperables viajan como valores, no como excepciones: Electron solo conserva
 * el `message` de un error lanzado en `ipcMain.handle`.
 */
export type IpcResult<T, E extends IpcErrorCode = IpcErrorCode> =
  { ok: true; value: T } | { ok: false; error: IpcError<E> }
