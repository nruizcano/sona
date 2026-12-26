import {
  DEFAULT_WORKSPACE_SETTINGS,
  WorkspaceSettingsSchema,
  type WorkspaceSettings
} from '@shared/ui/workspace'
import type { SettingsStore } from '../../settings/store'
import type { IpcHandlers } from '../dispatch'

export const WATERFALL_MODE_KEY = 'workspace.waterfallMode'

export interface WorkspaceHandlersDeps {
  /** Ajustes de la app (tabla `settings`). */
  store: SettingsStore
}

/** Handlers del dominio `workspace` (SONA-67). La entrada ya llega validada por `dispatch`. */
export function createWorkspaceHandlers({
  store
}: WorkspaceHandlersDeps): Pick<IpcHandlers, 'workspace:getSettings' | 'workspace:setSettings'> {
  /** Lo guardado o, si falta o no es válido, lo de por defecto. */
  const read = (): WorkspaceSettings => {
    const saved = WorkspaceSettingsSchema.safeParse({
      waterfallMode: store.get(WATERFALL_MODE_KEY)
    })
    return saved.success ? saved.data : { ...DEFAULT_WORKSPACE_SETTINGS }
  }
  return {
    'workspace:getSettings': read,
    'workspace:setSettings': ({ waterfallMode }) => {
      if (waterfallMode !== undefined) store.set({ [WATERFALL_MODE_KEY]: waterfallMode })
      return read()
    }
  }
}
