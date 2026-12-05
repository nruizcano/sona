import type { Locale } from '@shared/i18n/locales'

/**
 * Actualiza `<html lang>` con el idioma efectivo (ADR 0012 D7): lo usan los
 * lectores de pantalla y la separación de palabras. `index.html` arranca con
 * `lang="es"`.
 */
export function applyDocumentLanguage(locale: Locale, doc: Document = document): void {
  doc.documentElement.lang = locale
}
