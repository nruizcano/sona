import type { Locale } from '@shared/i18n/locales'

/**
 * Nombre de cada idioma **en su propio idioma**, para el selector de Ajustes
 * (ADR 0012 D12 punto 5). No se traducen: son iguales con la interfaz en
 * cualquier idioma, por eso no están en los catálogos.
 */
export const LOCALE_NATIVE_NAMES: Readonly<Record<Locale, string>> = {
  es: 'Español',
  'en-GB': 'English (UK)'
}
