/**
 * Idiomas de Sona y preferencias de idioma (ADR 0012 D2).
 *
 * Código **puro** (sin Electron, React, DOM ni zod): lo importan `main`, el
 * preload y el renderer. Los esquemas de zod están en `schema.ts`.
 */

/** Idiomas de la interfaz. `es` es español de España; `en-GB`, inglés británico. */
export const SUPPORTED_LOCALES = ['es', 'en-GB'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** Preferencia guardada: un idioma fijo o "usar el idioma del sistema". */
export const LOCALE_PREFERENCES = ['system', ...SUPPORTED_LOCALES] as const
export type LocalePreference = (typeof LOCALE_PREFERENCES)[number]

/** Idioma si el sistema no tiene ni español ni inglés (respuesta 1 de la autora). */
export const FALLBACK_LOCALE: Locale = 'en-GB'

/** Catálogo de referencia: se escribe primero y los demás se comparan con él. */
export const SOURCE_LOCALE: Locale = 'es'

/**
 * Nombres de las notas (`terminologia.md` §9, decisión 2). Solo se aplica en
 * `es`; en `en-GB` siempre se usan letras.
 */
export const NOTE_NAMINGS = ['solfege', 'letters'] as const
export type NoteNaming = (typeof NOTE_NAMINGS)[number]

/**
 * Cifrado de los acordes (`terminologia.md` §9, decisión 1). Solo se aplica en
 * `es`; en `en-GB` siempre es el americano.
 */
export const CHORD_NAMINGS = ['american', 'latin'] as const
export type ChordNaming = (typeof CHORD_NAMINGS)[number]

/** Preferencias de idioma y notación que se guardan en `settings`. */
export interface I18nPreferences {
  localePreference: LocalePreference
  noteNaming: NoteNaming
  chordNaming: ChordNaming
}

/** Valores por defecto (ADR 0012 D2, tabla de preferencias). */
export const DEFAULT_I18N_PREFERENCES: Readonly<I18nPreferences> = {
  localePreference: 'system',
  noteNaming: 'solfege',
  chordNaming: 'american'
}

/** Comprueba en tiempo de ejecución si un valor es un idioma de la interfaz. */
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/**
 * Idioma de la interfaz que corresponde a una etiqueta BCP 47 del sistema, o
 * `null` si no es español ni inglés. Solo mira el idioma (la primera subetiqueta):
 * `es-ES`, `es-MX` o `es-419` → `es`; `en-US`, `en-GB` o `en-IE` → `en-GB`.
 */
export function localeFromLanguageTag(tag: string): Locale | null {
  const language = tag.trim().split(/[-_]/)[0]?.toLowerCase()
  if (language === 'es') return 'es'
  if (language === 'en') return 'en-GB'
  return null
}

/**
 * Idioma efectivo. Si la preferencia es `'system'`, recorre los idiomas del
 * sistema por orden y elige el primero que sea español o inglés (de cualquier
 * región). Si ninguno coincide, `FALLBACK_LOCALE`.
 *
 * En `main`, `systemLanguages` es `app.getPreferredSystemLanguages()` (no
 * `app.getLocale()`: no funciona antes de `ready` y le afecta `--lang`).
 */
export function resolveLocale(
  preference: LocalePreference,
  systemLanguages: readonly string[]
): Locale {
  if (preference !== 'system') return preference
  for (const tag of systemLanguages) {
    const locale = localeFromLanguageTag(tag)
    if (locale) return locale
  }
  return FALLBACK_LOCALE
}
