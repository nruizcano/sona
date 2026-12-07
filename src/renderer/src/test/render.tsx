import { render, type RenderOptions, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { i18n } from 'i18next'
import type { ChordNaming, Locale, NoteNaming } from '@shared/i18n/locales'
import type { I18nSettings } from '@shared/i18n/schema'
import { DEFAULT_APPEARANCE } from '@shared/ui/appearance'
import { createI18n } from '../i18n'
import { I18nSettingsProvider } from '../i18n/I18nSettingsProvider'
import { createAppearanceStore, type AppearanceStore } from '../theme/appearanceStore'
import { AppearanceContext } from '../theme/useAppearance'

export interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  locale?: Locale
  noteNaming?: NoteNaming
  chordNaming?: ChordNaming
  /** Ajustes iniciales completos (por defecto, coherentes con `locale`). */
  settings?: Partial<I18nSettings>
  /**
   * Apariencia de la app (por defecto, la de serie aplicada a un elemento
   * suelto, para no tocar `<html>`). Los tests que miran los `data-*` de
   * `<html>` crean el suyo con `createAppearanceStore(document.documentElement, …)`.
   */
  appearance?: AppearanceStore
}

export interface RenderWithProvidersResult extends RenderResult {
  /** Instancia de i18next del test (nueva en cada llamada). */
  i18n: i18n
}

/** Crea una instancia de i18next para tests: una clave que falta **lanza**. */
export function createTestI18n(locale: Locale): i18n {
  return createI18n(locale, {
    onMissingKey: (languages, ns, key) => {
      throw new Error(`Falta la clave "${ns}:${key}" (${languages.join(', ')})`)
    }
  })
}

/**
 * Render de los tests de componentes (ADR 0012 D13): crea una instancia
 * **nueva** de i18next en cada test (sin estado global entre tests) y monta
 * los proveedores de idioma, de preferencias musicales y de apariencia. Todos los tests de
 * componentes la usan en lugar de `render`.
 */
export function renderWithProviders(
  ui: ReactElement,
  {
    locale = 'es',
    noteNaming = 'solfege',
    chordNaming = 'american',
    settings,
    appearance = createAppearanceStore(document.createElement('div'), DEFAULT_APPEARANCE, null),
    ...options
  }: RenderWithProvidersOptions = {}
): RenderWithProvidersResult {
  const i18n = createTestI18n(locale)
  const initial: I18nSettings = {
    localePreference: 'system',
    effectiveLocale: locale,
    systemLanguages: [locale === 'es' ? 'es-ES' : 'en-GB'],
    noteNaming,
    chordNaming,
    ...settings
  }
  const result = render(
    <I18nextProvider i18n={i18n}>
      <I18nSettingsProvider initial={initial}>
        <AppearanceContext value={appearance}>{ui}</AppearanceContext>
      </I18nSettingsProvider>
    </I18nextProvider>,
    options
  )
  return { ...result, i18n }
}
