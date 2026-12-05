import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  LOCALE_PREFERENCES,
  NOTE_NAMINGS,
  resolveLocale,
  type Locale,
  type LocalePreference,
  type NoteNaming
} from '@shared/i18n/locales'
import type { I18nSettingsPatch } from '@shared/i18n/schema'
import { createMusicFormatter } from '@shared/music/format'
import { LOCALE_NATIVE_NAMES } from '../i18n/localeNames'
import { useI18nSettings } from '../i18n/settingsContext'
import { useLocale } from '../i18n/useLocale'
import { useErrorMessage } from '../lib/errorMessages'

/** Clave del nombre de cada idioma en el idioma de la interfaz ("español" / "Spanish"). */
const LANGUAGE_NAME_KEYS = {
  es: 'languageNames.es',
  'en-GB': 'languageNames.enGB'
} as const satisfies Record<Locale, string>

/** Ejemplo de cada sistema de nombres: "do re mi" / "C D E" (los da el formateador). */
const NOTE_NAMING_EXAMPLES: Readonly<Record<NoteNaming, string>> = Object.fromEntries(
  NOTE_NAMINGS.map((noteNaming) => {
    const format = createMusicFormatter({ locale: 'es', noteNaming, chordNaming: 'american' })
    const steps = (['C', 'D', 'E'] as const).map((step) =>
      format.pitch({ step, alter: 0 }, { context: 'inline' })
    )
    return [noteNaming, steps.join(' ')]
  })
) as Record<NoteNaming, string>

const isLocalePreference = (value: string): value is LocalePreference =>
  (LOCALE_PREFERENCES as readonly string[]).includes(value)
const isNoteNaming = (value: string): value is NoteNaming =>
  (NOTE_NAMINGS as readonly string[]).includes(value)

/**
 * Idioma y nombres de las notas (ADR 0012 D12 punto 5). "Nombres de las
 * notas" solo se ofrece en español: en inglés británico siempre son letras.
 * El cifrado latino no tiene selector todavía (prioridad baja,
 * `terminologia.md` §9, decisión 1).
 */
export function LanguageSettings(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const { settings, update } = useI18nSettings()
  const locale = useLocale()
  const errorMessage = useErrorMessage()
  const [saving, setSaving] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const headingId = useId()
  const languageId = useId()
  const noteNamingId = useId()

  const systemLocale = resolveLocale('system', settings.systemLanguages)

  async function save(patch: I18nSettingsPatch): Promise<void> {
    setSaving(true)
    setErrorText(null)
    try {
      const result = await update(patch)
      if (!result.ok) setErrorText(errorMessage(result.error).text)
    } catch (error) {
      console.error('[ipc] i18n:setSettings rechazada', error)
      setErrorText(errorMessage(null).text)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>{t('title')}</h2>
      <div className="settings-field">
        <label htmlFor={languageId}>{t('language')}</label>
        <select
          id={languageId}
          value={settings.localePreference}
          disabled={saving}
          onChange={(event) => {
            const value = event.target.value
            if (isLocalePreference(value)) void save({ localePreference: value })
          }}
        >
          <option value="system">
            {t('systemLanguage', { language: t(LANGUAGE_NAME_KEYS[systemLocale]) })}
          </option>
          <option value="es" lang="es">
            {LOCALE_NATIVE_NAMES.es}
          </option>
          <option value="en-GB" lang="en-GB">
            {LOCALE_NATIVE_NAMES['en-GB']}
          </option>
        </select>
      </div>
      {locale === 'es' && (
        <div className="settings-field">
          <label htmlFor={noteNamingId}>{t('noteNaming')}</label>
          <select
            id={noteNamingId}
            value={settings.noteNaming}
            disabled={saving}
            onChange={(event) => {
              const value = event.target.value
              if (isNoteNaming(value)) void save({ noteNaming: value })
            }}
          >
            {NOTE_NAMINGS.map((noteNaming) => (
              <option key={noteNaming} value={noteNaming}>
                {NOTE_NAMING_EXAMPLES[noteNaming]}
              </option>
            ))}
          </select>
        </div>
      )}
      {errorText && <p role="alert">{errorText}</p>}
    </section>
  )
}
