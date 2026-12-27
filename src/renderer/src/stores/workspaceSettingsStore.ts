import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { SonaApi } from '@shared/ipc/api'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type WaterfallMode,
  type WorkspaceSettings
} from '@shared/ui/workspace'

/** Ajustes del espacio de trabajo. `main` los guarda entre sesiones. */
export interface WorkspaceSettingsState extends Readonly<WorkspaceSettings> {
  /** La última elección no se ha podido guardar: vale hasta cerrar Sona. */
  readonly saveFailed: boolean
  /** La cascada mágica iba lenta: se ve la simple hasta cerrar Sona o volver a elegir. */
  readonly magicTooSlow: boolean
  readonly reportMagicTooSlow: () => void
  /** Lee lo guardado. Si falla, se sigue con lo que hay. */
  readonly load: () => Promise<void>
  /** Cambia la cascada en el acto y la guarda. */
  readonly setWaterfallMode: (mode: WaterfallMode) => Promise<void>
  /** Si las notas suenan al elegirlas en Editar (SONA-68). */
  readonly setNoteSound: (noteSound: boolean) => Promise<void>
}

export type WorkspaceSettingsStore = StoreApi<WorkspaceSettingsState>

export interface WorkspaceSettingsDeps {
  /** Acceso a `window.sona`. Es una función para leerlo al usarlo (tests). */
  readonly sona: () => Pick<SonaApi, 'workspace'>
}

export function createWorkspaceSettingsStore(
  { sona }: WorkspaceSettingsDeps = { sona: () => window.sona }
): WorkspaceSettingsStore {
  return createStore<WorkspaceSettingsState>()((set, get) => {
    /** Cuenta las elecciones: una respuesta anterior a la última no manda. */
    let choices = 0

    const choose = async (choice: Partial<WorkspaceSettings>): Promise<void> => {
      const request = ++choices
      set({ ...choice, saveFailed: false })
      let saved = false
      try {
        saved = (await sona().workspace.setSettings(choice)).ok
      } catch (rejection: unknown) {
        console.error('[ipc] workspace:setSettings rechazada', rejection)
      }
      if (!saved && request === choices) set({ saveFailed: true })
    }

    return {
      ...DEFAULT_WORKSPACE_SETTINGS,
      saveFailed: false,
      magicTooSlow: false,
      reportMagicTooSlow: () => set({ magicTooSlow: true }),

      load: async () => {
        const request = choices
        try {
          const result = await sona().workspace.getSettings()
          // Lo elegido y no guardado vale más que lo que hay en el disco.
          if (!result.ok || request !== choices || get().saveFailed) return
          set(result.value)
        } catch (rejection: unknown) {
          console.error('[ipc] workspace:getSettings rechazada', rejection)
        }
      },

      setWaterfallMode: (waterfallMode) => {
        set({ magicTooSlow: false })
        return choose({ waterfallMode })
      },
      setNoteSound: (noteSound) => choose({ noteSound })
    }
  })
}

/** Almacén de la ventana. */
export const workspaceSettingsStore = createWorkspaceSettingsStore()

export function useWorkspaceSettings<T>(selector: (state: WorkspaceSettingsState) => T): T {
  return useStore(workspaceSettingsStore, selector)
}
