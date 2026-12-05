import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { createSonaApi, type IpcTransport } from './api'

/**
 * Preload (se ejecuta con `sandbox: true` y `contextIsolation: true`).
 * Expone solo funciones concretas y tipadas en `window.sona`; nunca
 * `ipcRenderer`, el `IpcRendererEvent` ni otros objetos de Electron.
 * No importa zod ni el contrato como valor (regla de ESLint, ADR 0008 D1).
 */
const transport: IpcTransport = {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  on: (event, listener) => {
    // No se pasa nunca el IpcRendererEvent: da acceso a ipcRenderer.
    const wrapped = (_event: IpcRendererEvent, payload: unknown): void => listener(payload)
    ipcRenderer.on(event, wrapped)
    return () => {
      ipcRenderer.removeListener(event, wrapped)
    }
  }
}

contextBridge.exposeInMainWorld('sona', createSonaApi(transport))
