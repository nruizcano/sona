/**
 * Estado de la apariencia en `main` (ADR 0014 D5 y D6). La fuente de verdad son
 * los ajustes guardados en `settings`; este servicio los lee, guarda los
 * cambios y avisa a quien lo necesite (el tema nativo y el renderer).
 */
import type { Appearance, AppearancePatch } from '@shared/ui/appearance'
import type { SettingsStore } from '../settings/store'
import { readAppearance, writeAppearance } from './preferences'

export interface AppearanceServiceDeps {
  store: SettingsStore
  /**
   * Se llama tras guardar un cambio que modifica algún valor, con los ajustes
   * completos (p. ej. aplicar `nativeTheme.themeSource` y emitir
   * `appearance:settingsChanged`). No se llama si el cambio no modifica nada.
   */
  onChange?: (settings: Appearance, previous: Appearance) => void
}

export interface AppearanceService {
  /** Ajustes completos (`appearance:getSettings`). */
  getSettings(): Appearance
  /** Guarda los campos de `patch` y devuelve los ajustes completos (`appearance:setSettings`). */
  setSettings(patch: AppearancePatch): Appearance
}

export function createAppearanceService(deps: AppearanceServiceDeps): AppearanceService {
  const getSettings = (): Appearance => readAppearance(deps.store)

  return {
    getSettings,
    setSettings(patch) {
      const previous = getSettings()
      // Primero el disco: si falla, nada cambia (y dispatch devuelve INTERNAL).
      writeAppearance(deps.store, patch)
      const next = getSettings()
      const changed = (Object.keys(next) as (keyof Appearance)[]).some(
        (field) => next[field] !== previous[field]
      )
      if (changed) deps.onChange?.(next, previous)
      return next
    }
  }
}
