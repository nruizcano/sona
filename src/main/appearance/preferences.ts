/**
 * Ajustes de apariencia guardados en `settings` (ADR 0014 D6). Las claves, los
 * valores y los valores por defecto están en `src/shared/ui/appearance.ts`.
 *
 * Al leer, un valor que falta o que no es válido (BD editada a mano, versión
 * anterior…) se sustituye por el valor por defecto de esa clave: un ajuste
 * roto nunca invalida los demás.
 */
import {
  AppearanceSettingsSchema,
  DEFAULT_APPEARANCE,
  type Appearance,
  type AppearancePatch
} from '@shared/ui/appearance'
import type { SettingsStore } from '../settings/store'

/** Clave de `settings` de cada ajuste. */
export const APPEARANCE_SETTING_KEYS = {
  theme: 'ui.theme',
  contrast: 'ui.contrast',
  textSize: 'ui.textSize',
  textWeight: 'ui.textWeight',
  font: 'ui.font',
  controlSize: 'ui.controlSize',
  motion: 'ui.motion',
  textSpacing: 'ui.textSpacing'
} as const satisfies Record<keyof Appearance, string>

const FIELDS = Object.keys(APPEARANCE_SETTING_KEYS) as (keyof Appearance)[]

/** Lee los ajustes, con sus valores por defecto. No lanza por valores inválidos. */
export function readAppearance(store: SettingsStore): Appearance {
  const result: Record<string, string> = {}
  for (const field of FIELDS) {
    const parsed = AppearanceSettingsSchema.shape[field].safeParse(
      store.get(APPEARANCE_SETTING_KEYS[field])
    )
    result[field] = parsed.success ? parsed.data : DEFAULT_APPEARANCE[field]
  }
  return result as Appearance
}

/**
 * Lectura para el arranque (antes de crear la ventana). Si el almacén falla,
 * los valores por defecto: el arranque nunca falla por esto (D6).
 */
export function readStartupAppearance(store: SettingsStore): Appearance {
  try {
    return readAppearance(store)
  } catch {
    return { ...DEFAULT_APPEARANCE }
  }
}

/** Guarda solo los campos que vienen en `patch` (ya validado por el contrato), todos o ninguno. */
export function writeAppearance(store: SettingsStore, patch: AppearancePatch): void {
  const entries: Record<string, string> = {}
  for (const field of FIELDS) {
    const value = patch[field]
    if (value !== undefined) entries[APPEARANCE_SETTING_KEYS[field]] = value
  }
  if (Object.keys(entries).length > 0) store.set(entries)
}
