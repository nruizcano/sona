import './styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { App } from './App'
import { createI18n } from './i18n'
import { applyDocumentLanguage } from './i18n/documentLanguage'
import { I18nSettingsProvider } from './i18n/I18nSettingsProvider'
import { loadI18nSettings } from './i18n/loadSettings'

/**
 * Arranque: antes del primer render se leen los ajustes de idioma de `main`
 * (ADR 0012 D12 punto 2), para que la primera pantalla ya salga en su idioma.
 * `loadI18nSettings` no rechaza: si `main` falla, usa el idioma del navegador.
 */
async function bootstrap(container: HTMLElement): Promise<void> {
  const settings = await loadI18nSettings(window.sona, navigator.languages)
  const i18n = createI18n(settings.effectiveLocale)
  applyDocumentLanguage(settings.effectiveLocale)

  createRoot(container).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <I18nSettingsProvider initial={settings}>
          <App />
        </I18nSettingsProvider>
      </I18nextProvider>
    </StrictMode>
  )
}

const container = document.getElementById('root')
if (!container) throw new Error('No se encuentra el elemento #root')
void bootstrap(container)
