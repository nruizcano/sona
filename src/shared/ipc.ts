/**
 * Contrato IPC entre el renderer (front) y el proceso principal (back).
 *
 * Propiedad de `back`. Cualquier cambio aquí debe comunicarse a `front`.
 *
 * Convenciones:
 * - Cada canal se llama `<dominio>:<acción>` (p. ej. `app:getVersion`) y se
 *   expone en el renderer como `window.sona.<dominio>.<acción>(...)`.
 * - Todos los canales son petición/respuesta (`ipcRenderer.invoke` /
 *   `ipcMain.handle`). Los eventos de main → renderer se añadirán cuando haga falta.
 * - Los argumentos que llegan a `main` se validan siempre allí (ver `src/main/ipc/`).
 * - Este fichero es código puro: sin Node ni DOM.
 */

/** Nombres de los canales IPC. Única fuente de verdad. */
export const IPC_CHANNELS = {
  app: {
    getVersion: 'app:getVersion'
  }
} as const

type ValuesOf<T> = T[keyof T]

/** Unión de todos los nombres de canal. */
export type IpcChannel = ValuesOf<{
  [D in keyof typeof IPC_CHANNELS]: ValuesOf<(typeof IPC_CHANNELS)[D]>
}>

/**
 * Tipos de petición (argumentos) y respuesta de cada canal.
 * `main` y `preload` se tipan a partir de este mapa.
 */
export interface IpcContract {
  'app:getVersion': { args: []; result: string }
}

export type IpcArgs<C extends IpcChannel> = IpcContract[C]['args']
export type IpcResult<C extends IpcChannel> = IpcContract[C]['result']

/** API que el preload expone en `window.sona`. */
export interface SonaApi {
  readonly app: {
    /** Versión de la app (la de `package.json`). */
    getVersion(): Promise<string>
  }
}

/** Lista plana de todos los canales (útil para validar y para tests). */
export const ALL_IPC_CHANNELS: readonly IpcChannel[] = Object.values(IPC_CHANNELS).flatMap(
  (domain) => Object.values(domain)
)

/** Comprueba en tiempo de ejecución si un valor es un canal IPC conocido. */
export function isIpcChannel(value: unknown): value is IpcChannel {
  return typeof value === 'string' && (ALL_IPC_CHANNELS as readonly string[]).includes(value)
}
