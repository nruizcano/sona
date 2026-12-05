import { createContext, useContext } from 'react'
import type { I18nSettings, I18nSettingsPatch } from '@shared/i18n/schema'
import type { IpcChannelResult } from '@shared/ipc/api'

export interface I18nSettingsContextValue {
  /** Ajustes de idioma y notación tal como los devolvió `main` la última vez. */
  readonly settings: I18nSettings
  /**
   * Guarda los cambios con `window.sona.i18n.setSettings` y, si van bien,
   * cambia el idioma de la interfaz sin recargar y actualiza `<html lang>`.
   * Si el puente rechaza la promesa, se propaga el rechazo.
   */
  readonly update: (patch: I18nSettingsPatch) => Promise<IpcChannelResult<'i18n:setSettings'>>
}

export const I18nSettingsContext = createContext<I18nSettingsContextValue | null>(null)

/** Ajustes de idioma y notación (proveedor: `I18nSettingsProvider`). */
export function useI18nSettings(): I18nSettingsContextValue {
  const value = useContext(I18nSettingsContext)
  if (!value) throw new Error('useI18nSettings necesita <I18nSettingsProvider>')
  return value
}
