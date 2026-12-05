/**
 * i18n del renderer (ADR 0012 D5): i18next + react-i18next con los catálogos
 * empaquetados (sin carga diferida ni lectura del disco: la CSP no cambia).
 */
import i18next, { type i18n } from 'i18next'
import { SOURCE_LOCALE, SUPPORTED_LOCALES, type Locale } from '@shared/i18n/locales'
import { enGB } from './locales/en-GB'
import { es } from './locales/es'

/** Catálogos de la interfaz por idioma. */
export const RESOURCES = { es, 'en-GB': enGB } as const satisfies Record<Locale, object>

/** *Namespace* por defecto (`t('version')` = `t('common:version')`). */
export const DEFAULT_NS = 'common'

/** Se llama cuando `t()` no encuentra una clave (ver `CreateI18nOptions`). */
export type MissingKeyHandler = (languages: readonly string[], ns: string, key: string) => void

export interface CreateI18nOptions {
  /**
   * Solo para tests (ADR 0012 D13): activa `saveMissing` y llama a esta función
   * con cada clave que falta. El ayudante de render la usa para **lanzar**, de
   * modo que una clave dinámica inexistente hace fallar el test.
   */
  onMissingKey?: MissingKeyHandler
}

/**
 * Crea una instancia **nueva** de i18next (sin estado global) en el idioma
 * indicado. Es síncrona (`initAsync: false`): al volver ya traduce.
 */
export function createI18n(locale: Locale, { onMissingKey }: CreateI18nOptions = {}): i18n {
  const instance = i18next.createInstance()
  void instance.init({
    lng: locale,
    fallbackLng: SOURCE_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    resources: RESOURCES,
    ns: Object.keys(es),
    defaultNS: DEFAULT_NS,
    initAsync: false,
    // React ya escapa lo que pinta.
    interpolation: { escapeValue: false },
    returnNull: false,
    react: { useSuspense: false },
    ...(onMissingKey
      ? {
          saveMissing: true,
          missingKeyHandler: (languages: readonly string[], ns: string, key: string) =>
            onMissingKey(languages, ns, key)
        }
      : {})
  })
  return instance
}
