/**
 * Instancia de i18next de `main` (ADR 0012 D5): solo para los textos que
 * muestra el proceso principal (diálogos nativos, menús, notificaciones).
 * Sin React. Los textos de la interfaz viven en el renderer.
 */
import i18next, { type i18n } from 'i18next'
import { SOURCE_LOCALE, SUPPORTED_LOCALES, type Locale } from '@shared/i18n/locales'
import { enGB } from './locales/en-GB'
import { es } from './locales/es'

/** Catálogos de `main` por idioma. */
export const MAIN_RESOURCES = { es, 'en-GB': enGB } as const satisfies Record<Locale, object>

/** *Namespace* por defecto de `main`. */
export const MAIN_DEFAULT_NS = 'main'

/**
 * Crea una instancia **nueva** de i18next (sin estado global) con los recursos
 * empaquetados. Es síncrona (`initAsync: false`): al volver ya traduce.
 */
export function createMainI18n(locale: Locale): i18n {
  const instance = i18next.createInstance()
  void instance.init({
    lng: locale,
    fallbackLng: SOURCE_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    resources: MAIN_RESOURCES,
    ns: Object.keys(es),
    defaultNS: MAIN_DEFAULT_NS,
    initAsync: false,
    // main no genera HTML: sin escapar (igual que el renderer, donde escapa React).
    interpolation: { escapeValue: false },
    returnNull: false
  })
  return instance
}
