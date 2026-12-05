import type { IpcHandlers } from '../dispatch'

export interface AppHandlersDeps {
  /** Versión de la app (en Electron, `app.getVersion()`). */
  getVersion: () => string
}

/** Handlers del dominio `app`. */
export function createAppHandlers(deps: AppHandlersDeps): Pick<IpcHandlers, 'app:getVersion'> {
  return {
    'app:getVersion': () => deps.getVersion()
  }
}
