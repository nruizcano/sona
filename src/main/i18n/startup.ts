/**
 * Arranque del idioma (ADR 0012 D3). Se llama **antes de `app.whenReady()`**:
 *
 * 1. Lee `ui.locale` de los ajustes (si falla, `system`).
 * 2. `effectiveLocale = resolveLocale(preferencia, idiomas del sistema)`.
 * 3. Fija `--lang` de Chromium con ese idioma, para que `navigator.language` y
 *    los textos internos de Chromium coincidan con la app desde el arranque.
 * 4. Crea la instancia de i18next de `main` y el servicio de idioma.
 *
 * Sin Electron: recibe lo que necesita para poder testearlo.
 */
import type { i18n } from 'i18next'
import { resolveLocale, type Locale } from '@shared/i18n/locales'
import type { SettingsStore } from '../settings/store'
import { createMainI18n } from './index'
import { readStartupLocalePreference } from './preferences'
import { createI18nService, type I18nService } from './service'

export interface I18nStartupDeps {
  store: SettingsStore
  /** `app.getPreferredSystemLanguages()`: funciona antes de `ready` y no le afecta `--lang`. */
  getSystemLanguages: () => readonly string[]
  /** `app.commandLine.appendSwitch('lang', locale)`. */
  setChromiumLanguage: (locale: Locale) => void
}

export interface I18nRuntime {
  /** Idioma efectivo con el que arranca la app. */
  initialLocale: Locale
  /** Instancia de i18next de `main`. */
  i18n: i18n
  /** Estado del idioma (fuente de verdad) y handlers de `i18n:*`. */
  service: I18nService
}

export function startI18n(deps: I18nStartupDeps): I18nRuntime {
  const preference = readStartupLocalePreference(deps.store)
  const initialLocale = resolveLocale(preference, deps.getSystemLanguages())
  deps.setChromiumLanguage(initialLocale)

  const instance = createMainI18n(initialLocale)
  const service = createI18nService({
    store: deps.store,
    getSystemLanguages: deps.getSystemLanguages,
    initialLocale,
    // Los textos de main cambian al momento; el `--lang` de Chromium, en el siguiente arranque.
    onLocaleChange: (locale) => instance.changeLanguage(locale)
  })
  return { initialLocale, i18n: instance, service }
}
