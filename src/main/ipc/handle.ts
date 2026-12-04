import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { IpcArgs, IpcChannel, IpcResult } from '@shared/ipc'
import { isAppUrl } from '../security/policy'

type ArgsValidator<C extends IpcChannel> = (channel: C, args: readonly unknown[]) => IpcArgs<C>
type Handler<C extends IpcChannel> = (
  args: IpcArgs<C>,
  event: IpcMainInvokeEvent
) => IpcResult<C> | Promise<IpcResult<C>>

/**
 * Registra un canal de petición/respuesta tipado según `IpcContract`.
 *
 * Antes de llamar al handler:
 * 1. comprueba que la petición viene del frame de la propia app;
 * 2. valida los argumentos con `validate` (que lanza si no son correctos).
 */
export function handle<C extends IpcChannel>(
  channel: C,
  appEntryUrl: string,
  validate: ArgsValidator<C>,
  handler: Handler<C>
): void {
  ipcMain.handle(channel, async (event, ...rawArgs: unknown[]) => {
    if (!isAppUrl(event.senderFrame?.url, appEntryUrl)) {
      throw new Error(`IPC ${channel}: remitente no autorizado`)
    }
    const args = validate(channel, rawArgs)
    return handler(args, event)
  })
}
