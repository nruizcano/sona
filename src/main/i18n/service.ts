/**
 * Estado del idioma en `main` (ADR 0012 D3 y D4). `main` es la **única fuente
 * de verdad** del idioma efectivo: lo que dependa del idioma en `main`
 * (diálogos, IA, exportar) lo lee de aquí con `getEffectiveLocale()`, nunca de
 * un parámetro enviado por el renderer.
 */
import { resolveLocale, type I18nPreferences, type Locale } from '@shared/i18n/locales'
import type { I18nSettings, I18nSettingsPatch } from '@shared/i18n/schema'
import type { SettingsStore } from '../settings/store'
import { readI18nPreferences, writeI18nPreferences } from './preferences'

export interface I18nServiceDeps {
  store: SettingsStore
  /** Idiomas preferidos del sistema (en Electron, `app.getPreferredSystemLanguages()`). */
  getSystemLanguages: () => readonly string[]
  /** Idioma efectivo con el que arrancó la app (el mismo que se pasó a `--lang`). */
  initialLocale: Locale
  /** Se llama al cambiar el idioma efectivo (p. ej. `changeLanguage` de la instancia de main). */
  onLocaleChange?: (locale: Locale) => void | Promise<unknown>
}

export interface I18nService {
  /** Idioma efectivo actual. */
  getEffectiveLocale(): Locale
  /** Preferencias guardadas (idioma, nombres de notas y cifrado). */
  getPreferences(): I18nPreferences
  /** Ajustes completos para el renderer (`i18n:getSettings`). */
  getSettings(): I18nSettings
  /**
   * Guarda los campos de `patch`, recalcula el idioma efectivo si cambia la
   * preferencia y devuelve los ajustes completos (`i18n:setSettings`). El
   * `--lang` de Chromium se actualiza en el siguiente arranque.
   */
  setSettings(patch: I18nSettingsPatch): Promise<I18nSettings>
}

export function createI18nService(deps: I18nServiceDeps): I18nService {
  let effectiveLocale = deps.initialLocale

  const systemLanguages = (): string[] => [...deps.getSystemLanguages()]

  function getSettings(): I18nSettings {
    return {
      ...readI18nPreferences(deps.store),
      effectiveLocale,
      systemLanguages: systemLanguages()
    }
  }

  return {
    getEffectiveLocale: () => effectiveLocale,
    getPreferences: () => readI18nPreferences(deps.store),
    getSettings,
    async setSettings(patch) {
      // Primero el disco: si falla, nada cambia (y dispatch devuelve INTERNAL).
      writeI18nPreferences(deps.store, patch)
      if (patch.localePreference !== undefined) {
        const next = resolveLocale(patch.localePreference, deps.getSystemLanguages())
        if (next !== effectiveLocale) {
          effectiveLocale = next
          await deps.onLocaleChange?.(next)
        }
      }
      return getSettings()
    }
  }
}
