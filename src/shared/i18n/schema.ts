import * as z from 'zod'
import { CHORD_NAMINGS, LOCALE_PREFERENCES, NOTE_NAMINGS, SUPPORTED_LOCALES } from './locales'

/**
 * Esquemas del dominio `i18n` del contrato IPC (ADR 0012 D4). Los importa
 * `src/shared/ipc/contract.ts`.
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */

/** Ajustes de idioma tal como los devuelve `main`. */
export const I18nSettingsSchema = z.object({
  /** Lo que eligió la usuaria (`system` por defecto). */
  localePreference: z.enum(LOCALE_PREFERENCES),
  /** Idioma que usa la app ahora. `main` es la única fuente de verdad. */
  effectiveLocale: z.enum(SUPPORTED_LOCALES),
  /** Idiomas preferidos del sistema, por orden (para "Idioma del sistema (español)"). */
  systemLanguages: z.array(z.string()),
  noteNaming: z.enum(NOTE_NAMINGS),
  chordNaming: z.enum(CHORD_NAMINGS)
})

export type I18nSettings = z.infer<typeof I18nSettingsSchema>

/** Cambios de los ajustes de idioma: solo los campos que cambian. */
export const I18nSettingsPatchSchema = z.strictObject({
  localePreference: z.enum(LOCALE_PREFERENCES).optional(),
  noteNaming: z.enum(NOTE_NAMINGS).optional(),
  chordNaming: z.enum(CHORD_NAMINGS).optional()
})

export type I18nSettingsPatch = z.infer<typeof I18nSettingsPatchSchema>
