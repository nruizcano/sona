import type { IpcHandlers } from './dispatch'
import { createAppHandlers, type AppHandlersDeps } from './handlers/app'

export { registerIpcHandlers } from './router'

/** Dependencias de todos los handlers (BD, clientes, `emit`…), inyectadas al crearlos. */
export interface IpcHandlersDeps {
  app: AppHandlersDeps
}

/** Junta los handlers de todos los dominios. Si falta un canal, el typecheck falla. */
export function createIpcHandlers(deps: IpcHandlersDeps): IpcHandlers {
  return {
    ...createAppHandlers(deps.app)
  }
}
