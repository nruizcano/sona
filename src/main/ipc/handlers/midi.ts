import { readPreferredMidiInput, writePreferredMidiInput } from '../../midi/preferredInput'
import type { SettingsStore } from '../../settings/store'
import type { IpcHandlers } from '../dispatch'

export interface MidiHandlersDeps {
  /** Ajustes de la app (tabla `settings`). */
  store: SettingsStore
}

/** Handlers del dominio `midi` (SONA-48). La entrada ya llega validada por `dispatch`. */
export function createMidiHandlers(
  deps: MidiHandlersDeps
): Pick<IpcHandlers, 'midi:getPreferredInput' | 'midi:setPreferredInput'> {
  return {
    'midi:getPreferredInput': () => readPreferredMidiInput(deps.store),
    'midi:setPreferredInput': ({ input }) => {
      writePreferredMidiInput(deps.store, input)
      return readPreferredMidiInput(deps.store)
    }
  }
}
