import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { I18nSettings, I18nSettingsPatch } from '@shared/i18n/schema'
import { applyDocumentLanguage } from './documentLanguage'
import { I18nSettingsContext, type I18nSettingsContextValue } from './settingsContext'

/**
 * Guarda los ajustes de idioma y notación (ADR 0012 D2 y D4) y los cambia
 * a través de `main`, que es la única fuente de verdad del idioma efectivo.
 * Debe ir dentro de `<I18nextProvider>`.
 */
export function I18nSettingsProvider({
  initial,
  children
}: {
  initial: I18nSettings
  children: ReactNode
}): React.JSX.Element {
  const { i18n } = useTranslation()
  const [settings, setSettings] = useState(initial)

  const update = useCallback(
    async (patch: I18nSettingsPatch) => {
      const result = await window.sona.i18n.setSettings(patch)
      if (result.ok) {
        const { effectiveLocale } = result.value
        if (i18n.language !== effectiveLocale) await i18n.changeLanguage(effectiveLocale)
        applyDocumentLanguage(effectiveLocale)
        setSettings(result.value)
      }
      return result
    },
    [i18n]
  )

  const value = useMemo<I18nSettingsContextValue>(() => ({ settings, update }), [settings, update])
  return <I18nSettingsContext value={value}>{children}</I18nSettingsContext>
}
