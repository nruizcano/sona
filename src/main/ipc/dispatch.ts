/**
 * Despacho de peticiones IPC (ADR 0008 D4). Función pura, sin Electron:
 * valida la entrada con el contrato, llama al handler y envuelve el resultado
 * en el sobre `{ ok, value } | { ok, error }`.
 */
import type { IpcChannelResult, IpcInput, IpcOutput } from '@shared/ipc/api'
import type { IpcChannel } from '@shared/ipc/channels'
import { ipcContract } from '@shared/ipc/contract'
import type { IpcError, IpcErrorCode, IpcValidationIssue } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'
import { AppError } from './errors'

/** Un handler por cada canal: si falta alguno, el typecheck falla. */
export type IpcHandlers = {
  [C in IpcChannel]: (input: IpcInput<C>) => IpcOutput<C> | Promise<IpcOutput<C>>
}

/** Registro de `main` (por defecto, `console`). Propiedades, no métodos: se pueden pasar sueltas. */
export interface IpcLogger {
  warn: (message: string, ...extra: unknown[]) => void
  error: (message: string, ...extra: unknown[]) => void
}

export interface DispatchOptions {
  /**
   * Modo estricto (desarrollo y tests; desactivado en la app empaquetada):
   * valida también la salida del handler y avisa si un handler devuelve un
   * código de error que su canal no declara.
   */
  validateOutput: boolean
  logger?: IpcLogger
}

const INTERNAL_ERROR: IpcError<'INTERNAL'> = { code: 'INTERNAL', message: 'Error interno' }

function invalidInput(
  channel: IpcChannel,
  issues: IpcValidationIssue[]
): IpcError<'INVALID_INPUT'> {
  // El mensaje no incluye nunca los valores recibidos.
  return {
    code: 'INVALID_INPUT',
    message: `IPC ${channel}: entrada no válida`,
    details: { issues }
  }
}

/** Convierte los `issues` de zod en issues del contrato: solo ruta y código. */
export function toValidationIssues(
  issues: readonly { path: readonly PropertyKey[]; code: string }[]
): IpcValidationIssue[] {
  return issues.map((issue) => ({
    path: issue.path.map((segment) => String(segment)).join('.'),
    code: issue.code
  }))
}

/**
 * Valida y ejecuta una petición del canal `channel`. Nunca lanza: cualquier
 * fallo se devuelve como `{ ok: false, error }`.
 */
export function dispatch<C extends IpcChannel>(
  channel: C,
  rawArgs: readonly unknown[],
  handlers: IpcHandlers,
  options: DispatchOptions
): Promise<IpcChannelResult<C>> {
  // El cuerpo trabaja con el sobre sin genérico; los tipos por canal los
  // garantizan el contrato (entrada validada) y `IpcHandlers` (salida).
  return dispatchUntyped(channel, rawArgs, handlers, options) as Promise<IpcChannelResult<C>>
}

async function dispatchUntyped(
  channel: IpcChannel,
  rawArgs: readonly unknown[],
  handlers: IpcHandlers,
  options: DispatchOptions
): Promise<IpcResult<unknown>> {
  const logger = options.logger ?? console
  const spec = ipcContract[channel]

  // 1. Cada canal recibe 0 o 1 argumento.
  if (rawArgs.length > 1) {
    return { ok: false, error: invalidInput(channel, [{ path: '', code: 'too_many_arguments' }]) }
  }

  // 2. Validación de la entrada.
  const parsed = spec.input.safeParse(rawArgs[0])
  if (!parsed.success) {
    return { ok: false, error: invalidInput(channel, toValidationIssues(parsed.error.issues)) }
  }

  try {
    // 3. Handler con la entrada validada.
    const handler = handlers[channel] as (input: unknown) => unknown
    const value = await handler(parsed.data)

    // 4. Salida (solo en modo estricto): si no cumple el esquema es un bug de main.
    if (options.validateOutput) {
      const output = spec.output.safeParse(value)
      if (!output.success) {
        logger.error(
          `IPC ${channel}: la salida del handler no cumple el contrato`,
          toValidationIssues(output.error.issues)
        )
        return { ok: false, error: INTERNAL_ERROR }
      }
    }

    // 5. Todo bien.
    return { ok: true, value }
  } catch (error) {
    // 6. Errores esperables.
    if (error instanceof AppError) {
      const appError = error as AppError
      const declared: readonly IpcErrorCode[] = spec.errors
      const generic = appError.code === 'INVALID_INPUT' || appError.code === 'INTERNAL'
      if (options.validateOutput && !generic && !declared.includes(appError.code)) {
        logger.warn(`IPC ${channel}: el handler devolvió ${appError.code}, que el canal no declara`)
      }
      return { ok: false, error: appError.toIpcError() }
    }
    // 7. Cualquier otra excepción: al log completa; al renderer, sin pila ni detalles.
    logger.error(`IPC ${channel}: excepción no prevista`, error)
    return { ok: false, error: INTERNAL_ERROR }
  }
}
