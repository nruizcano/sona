import type { WebContents } from 'electron'
import type { IpcEventPayload } from '@shared/ipc/api'
import type { IpcEvent } from '@shared/ipc/channels'
import { ipcEvents, type EventSpec } from '@shared/ipc/contract'
import type { IpcLogger } from './dispatch'
import { toValidationIssues } from './dispatch'

export interface EmitterOptions {
  /** Valida el `payload` con el contrato antes de enviarlo (desarrollo y tests). */
  validatePayload: boolean
  logger?: IpcLogger
}

type EventSender = Pick<WebContents, 'send' | 'isDestroyed'>

/**
 * Emisor genérico sobre un mapa de esquemas de eventos. Se exporta para poder
 * testearlo con eventos de ejemplo; en la app se usa `createEmitter`.
 */
export function createEmitterFor<Schemas extends Record<string, EventSpec>>(
  schemas: Schemas,
  getMainWebContents: () => EventSender | null | undefined,
  options: EmitterOptions
) {
  const logger = options.logger ?? console
  return function emit<E extends keyof Schemas & string>(event: E, payload: unknown): boolean {
    if (options.validatePayload) {
      const parsed = schemas[event]?.payload.safeParse(payload)
      if (!parsed?.success) {
        logger.error(
          `IPC ${event}: el payload no cumple el contrato`,
          parsed ? toValidationIssues(parsed.error.issues) : 'evento desconocido'
        )
        return false
      }
    }
    const contents = getMainWebContents()
    if (!contents || contents.isDestroyed()) return false
    contents.send(event, payload)
    return true
  }
}

/**
 * Emisor de eventos de `main` → renderer (ADR 0008 D4 y D6). Solo envía a la
 * ventana principal. Devuelve `false` si no se ha enviado (sin ventana o
 * payload inválido en modo estricto).
 */
export function createEmitter(
  getMainWebContents: () => EventSender | null | undefined,
  options: EmitterOptions
): <E extends IpcEvent>(event: E, payload: IpcEventPayload<E>) => boolean {
  return createEmitterFor(ipcEvents, getMainWebContents, options)
}
