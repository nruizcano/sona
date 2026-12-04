/**
 * Validación de los argumentos que llegan por IPC. Todo lo que viene del
 * renderer se trata como no fiable. Funciones puras, sin Electron.
 *
 * Nota: cuando haya canales con argumentos complejos se usará la librería de
 * esquemas que se acuerde en la ADR del contrato IPC (pendiente, ver ADR 0002).
 */

/** Error de validación de una petición IPC. No incluye los datos recibidos. */
export class IpcValidationError extends Error {
  constructor(channel: string, reason: string) {
    super(`IPC ${channel}: ${reason}`)
    this.name = 'IpcValidationError'
  }
}

/** Para canales sin argumentos: exige que no llegue ninguno. */
export function expectNoArgs(channel: string, args: readonly unknown[]): [] {
  if (args.length !== 0) {
    throw new IpcValidationError(channel, `se esperaban 0 argumentos y llegaron ${args.length}`)
  }
  return []
}
