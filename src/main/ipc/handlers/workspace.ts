import {
  DEFAULT_WORKSPACE_SETTINGS,
  WATERFALL_MODES,
  type WorkspaceSettings
} from '@shared/ui/workspace'
import type { SettingsStore } from '../../settings/store'
import type { IpcHandlers } from '../dispatch'

export const WATERFALL_MODE_KEY = 'workspace.waterfallMode'
export const NOTE_SOUND_KEY = 'workspace.noteSound'

export interface WorkspaceHandlersDeps {
  /** Ajustes de la app (tabla `settings`). */
  store: SettingsStore
}

/** Handlers del dominio `workspace` (SONA-67 y SONA-68). La entrada ya llega validada por `dispatch`. */
export function createWorkspaceHandlers({
  store
}: WorkspaceHandlersDeps): Pick<IpcHandlers, 'workspace:getSettings' | 'workspace:setSettings'> {
  /** Lo guardado o, en cada ajuste que falte o no sea válido, lo de por defecto. */
  const read = (): WorkspaceSettings => {
    const waterfallMode = store.get(WATERFALL_MODE_KEY)
    const noteSound = store.get(NOTE_SOUND_KEY)
    return {
      waterfallMode:
        WATERFALL_MODES.find((mode) => mode === waterfallMode) ??
        DEFAULT_WORKSPACE_SETTINGS.waterfallMode,
      noteSound:
        noteSound === 'true' || noteSound === 'false'
          ? noteSound === 'true'
          : DEFAULT_WORKSPACE_SETTINGS.noteSound
    }
  }
  return {
    'workspace:getSettings': read,
    'workspace:setSettings': ({ waterfallMode, noteSound }) => {
      store.set({
        ...(waterfallMode !== undefined && { [WATERFALL_MODE_KEY]: waterfallMode }),
        ...(noteSound !== undefined && { [NOTE_SOUND_KEY]: String(noteSound) })
      })
      return read()
    }
  }
}
