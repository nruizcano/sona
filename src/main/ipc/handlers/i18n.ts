import type { I18nService } from '../../i18n/service'
import type { IpcHandlers } from '../dispatch'

export interface I18nHandlersDeps {
  /** Estado del idioma de `main` (ADR 0012 D3 y D4). */
  service: Pick<I18nService, 'getSettings' | 'setSettings'>
}

/** Handlers del dominio `i18n` (ADR 0012 D4). La entrada ya llega validada por `dispatch`. */
export function createI18nHandlers(
  deps: I18nHandlersDeps
): Pick<IpcHandlers, 'i18n:getSettings' | 'i18n:setSettings'> {
  return {
    'i18n:getSettings': () => deps.service.getSettings(),
    'i18n:setSettings': (patch) => deps.service.setSettings(patch)
  }
}
