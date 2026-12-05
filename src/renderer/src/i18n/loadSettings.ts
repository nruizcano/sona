import { DEFAULT_I18N_PREFERENCES, resolveLocale } from '@shared/i18n/locales'
import type { I18nSettings } from '@shared/i18n/schema'
import type { SonaApi } from '@shared/ipc/api'

/**
 * Ajustes de idioma que se usan si `main` no responde: el idioma del sistema
 * según el navegador (ADR 0012 D12 punto 2) y las preferencias por defecto.
 */
export function fallbackI18nSettings(languages: readonly string[]): I18nSettings {
  return {
    ...DEFAULT_I18N_PREFERENCES,
    effectiveLocale: resolveLocale('system', languages),
    systemLanguages: [...languages]
  }
}

/**
 * Lee los ajustes de idioma antes del primer render (`main.tsx`). Si la
 * llamada falla o se rechaza, no bloquea el arranque: usa
 * `resolveLocale('system', navigator.languages)` y lo registra en consola.
 */
export async function loadI18nSettings(
  api: Pick<SonaApi, 'i18n'>,
  languages: readonly string[]
): Promise<I18nSettings> {
  try {
    const result = await api.i18n.getSettings()
    if (result.ok) return result.value
    console.error(`[ipc] i18n:getSettings: ${result.error.code}`, result.error.message)
  } catch (error) {
    console.error('[ipc] i18n:getSettings rechazada', error)
  }
  return fallbackI18nSettings(languages)
}
