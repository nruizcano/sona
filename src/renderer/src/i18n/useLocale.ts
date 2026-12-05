import { useTranslation } from 'react-i18next'
import { SOURCE_LOCALE, isLocale, type Locale } from '@shared/i18n/locales'

/** Idioma efectivo de la interfaz (el de la instancia de i18next del proveedor). */
export function useLocale(): Locale {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  return isLocale(language) ? language : SOURCE_LOCALE
}
