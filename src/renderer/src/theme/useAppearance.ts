import { createContext, useCallback, useContext, useSyncExternalStore } from 'react'
import type { IpcChannelResult } from '@shared/ipc/api'
import type { Appearance, AppearancePatch } from '@shared/ui/appearance'
import type { AppearanceStore } from './appearanceStore'

/**
 * Almacén de la apariencia de la app. Lo crea `main.tsx` una sola vez
 * (`<AppearanceContext value={store}>`) con los ajustes leídos antes del
 * primer render; los tests crean uno propio.
 */
export const AppearanceContext = createContext<AppearanceStore | null>(null)

/** El almacén de la apariencia (para la página de muestra, que hace vista previa). */
export function useAppearanceStore(): AppearanceStore {
  const store = useContext(AppearanceContext)
  if (!store) throw new Error('useAppearanceStore necesita <AppearanceContext>')
  return store
}

export interface AppearanceSettingsValue {
  /** Ajustes guardados tal como los devolvió `main` la última vez. */
  readonly settings: Appearance
  /**
   * Guarda los cambios con `window.sona.appearance.setSettings` y, si van
   * bien, los aplica al momento (sin esperar al evento
   * `appearance:settingsChanged`, que llega después con lo mismo). Si el
   * puente rechaza la promesa, se propaga el rechazo.
   */
  readonly update: (patch: AppearancePatch) => Promise<IpcChannelResult<'appearance:setSettings'>>
}

/** Ajustes de apariencia guardados; se actualizan al guardar y con `settingsChanged`. */
export function useAppearanceSettings(): AppearanceSettingsValue {
  const store = useAppearanceStore()
  const settings = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const update = useCallback(
    async (patch: AppearancePatch) => {
      const result = await window.sona.appearance.setSettings(patch)
      if (result.ok) store.set(result.value)
      return result
    },
    [store]
  )
  return { settings, update }
}
