import type { AppearanceService } from '../../appearance/service'
import type { IpcHandlers } from '../dispatch'

export interface AppearanceHandlersDeps {
  /** Ajustes de apariencia de `main` (ADR 0014 D6). */
  service: Pick<AppearanceService, 'getSettings' | 'setSettings'>
}

/** Handlers del dominio `appearance` (ADR 0014 D6). La entrada ya llega validada por `dispatch`. */
export function createAppearanceHandlers(
  deps: AppearanceHandlersDeps
): Pick<IpcHandlers, 'appearance:getSettings' | 'appearance:setSettings'> {
  return {
    'appearance:getSettings': () => deps.service.getSettings(),
    'appearance:setSettings': (patch) => deps.service.setSettings(patch)
  }
}
