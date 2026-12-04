import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type IpcArgs,
  type IpcChannel,
  type IpcResult,
  type SonaApi
} from '@shared/ipc'

/**
 * Preload (se ejecuta con `sandbox: true` y `contextIsolation: true`).
 * Expone solo funciones concretas y tipadas en `window.sona`; nunca
 * `ipcRenderer` ni objetos de Electron.
 */

function invoke<C extends IpcChannel>(channel: C, ...args: IpcArgs<C>): Promise<IpcResult<C>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<C>>
}

const api: SonaApi = {
  app: {
    getVersion: () => invoke(IPC_CHANNELS.app.getVersion)
  }
}

contextBridge.exposeInMainWorld('sona', api)
