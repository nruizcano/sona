import { app } from 'electron'
import { IPC_CHANNELS } from '@shared/ipc'
import { handle } from './handle'
import { expectNoArgs } from './validate'

/** Registra todos los handlers IPC. Se llama una vez, antes de crear la ventana. */
export function registerIpcHandlers(appEntryUrl: string): void {
  handle(IPC_CHANNELS.app.getVersion, appEntryUrl, expectNoArgs, () => app.getVersion())
}
