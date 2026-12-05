import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { ALL_IPC_CHANNELS } from '@shared/ipc/channels'
import { dispatch, type DispatchOptions, type IpcHandlers } from './dispatch'

export type { IpcHandlers } from './dispatch'

/** Decide si el frame que envía la petición es de la propia app. */
export type TrustedSenderCheck = (frame: IpcMainInvokeEvent['senderFrame']) => boolean

/**
 * Registra un `ipcMain.handle` por cada canal del contrato (ADR 0008 D4).
 *
 * Antes de despachar comprueba el remitente: si no es de la app, **lanza**
 * (el `invoke` se rechaza) y lo registra; un frame ajeno no recibe un sobre
 * con información. Recibe `ipcMain` como parámetro para poder testearlo.
 */
export function registerIpcHandlers(
  ipcMain: Pick<IpcMain, 'handle'>,
  handlers: IpcHandlers,
  isTrustedSender: TrustedSenderCheck,
  options: DispatchOptions
): void {
  const logger = options.logger ?? console
  for (const channel of ALL_IPC_CHANNELS) {
    ipcMain.handle(channel, (event, ...rawArgs: unknown[]) => {
      if (!isTrustedSender(event.senderFrame)) {
        logger.warn(`IPC ${channel}: petición rechazada de un remitente no autorizado`)
        throw new Error(`IPC ${channel}: remitente no autorizado`)
      }
      return dispatch(channel, rawArgs, handlers, options)
    })
  }
}
