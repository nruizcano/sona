/**
 * Preferencias de idioma y notación guardadas en `settings` (ADR 0012 D2).
 *
 * | Clave               | Valores                      | Por defecto |
 * |---------------------|------------------------------|-------------|
 * | `ui.locale`         | `system` \| `es` \| `en-GB`  | `system`    |
 * | `music.noteNaming`  | `solfege` \| `letters`       | `solfege`   |
 * | `music.chordNaming` | `american` \| `latin`        | `american`  |
 *
 * Al leer, un valor que falta o que no es válido (fichero editado a mano, versión
 * anterior…) se sustituye por el valor por defecto.
 */
import {
  CHORD_NAMINGS,
  DEFAULT_I18N_PREFERENCES,
  LOCALE_PREFERENCES,
  NOTE_NAMINGS,
  type I18nPreferences
} from '@shared/i18n/locales'
import type { SettingsStore } from '../settings/store'

/** Claves de `settings` de cada preferencia. */
export const I18N_SETTING_KEYS = {
  localePreference: 'ui.locale',
  noteNaming: 'music.noteNaming',
  chordNaming: 'music.chordNaming'
} as const satisfies Record<keyof I18nPreferences, string>

function pick<T extends string>(allowed: readonly T[], value: string | undefined, fallback: T): T {
  return value !== undefined && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}

/** Lee las preferencias, con sus valores por defecto. No lanza por valores inválidos. */
export function readI18nPreferences(store: SettingsStore): I18nPreferences {
  return {
    localePreference: pick(
      LOCALE_PREFERENCES,
      store.get(I18N_SETTING_KEYS.localePreference),
      DEFAULT_I18N_PREFERENCES.localePreference
    ),
    noteNaming: pick(
      NOTE_NAMINGS,
      store.get(I18N_SETTING_KEYS.noteNaming),
      DEFAULT_I18N_PREFERENCES.noteNaming
    ),
    chordNaming: pick(
      CHORD_NAMINGS,
      store.get(I18N_SETTING_KEYS.chordNaming),
      DEFAULT_I18N_PREFERENCES.chordNaming
    )
  }
}

/** Guarda solo las preferencias que vienen en `patch` (ya validadas por el contrato). */
export function writeI18nPreferences(store: SettingsStore, patch: Partial<I18nPreferences>): void {
  const entries: Record<string, string> = {}
  for (const name of Object.keys(I18N_SETTING_KEYS) as (keyof I18nPreferences)[]) {
    const value = patch[name]
    if (value !== undefined) entries[I18N_SETTING_KEYS[name]] = value
  }
  if (Object.keys(entries).length > 0) store.set(entries)
}

/**
 * Preferencia de idioma para el arranque (ADR 0012 D3). Si no se puede leer,
 * `system`: el arranque nunca falla por esto.
 */
export function readStartupLocalePreference(
  store: SettingsStore
): I18nPreferences['localePreference'] {
  try {
    return readI18nPreferences(store).localePreference
  } catch {
    return DEFAULT_I18N_PREFERENCES.localePreference
  }
}
