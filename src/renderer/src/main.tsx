import './styles/theme.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { RouterProvider } from 'react-router/dom'
import { createI18n } from './i18n'
import { applyDocumentLanguage } from './i18n/documentLanguage'
import { I18nSettingsProvider } from './i18n/I18nSettingsProvider'
import { loadI18nSettings } from './i18n/loadSettings'
import { createMidiConnectionStore } from './midi/connection'
import { MidiConnectionContext } from './midi/useMidiConnection'
import { router } from './router/router'
import { applyAppearance, loadAppearanceSettings, waitForFont } from './theme/appearance'

/**
 * Arranque: antes del primer render se leen, en paralelo, los ajustes de
 * idioma (ADR 0012 D12 punto 2) y de apariencia (ADR 0014 D6), se aplican los
 * `data-*` de `<html>` y se espera a la fuente elegida (300 ms como mucho), para
 * que la primera pantalla ya salga con su idioma, su tamaño y su fuente. Ninguna
 * de las dos lecturas rechaza: si `main` falla, se usan los valores por defecto.
 */
async function bootstrap(container: HTMLElement): Promise<void> {
  const [settings, appearance] = await Promise.all([
    loadI18nSettings(window.sona, navigator.languages),
    loadAppearanceSettings(window.sona)
  ])
  const i18n = createI18n(settings.effectiveLocale)
  applyDocumentLanguage(settings.effectiveLocale)

  const root = document.documentElement
  let disposeAppearance = applyAppearance(root, appearance)
  // Los cambios guardados desde Ajustes (o desde otra ventana) se aplican al momento.
  try {
    window.sona.appearance.onSettingsChanged((next) => {
      disposeAppearance()
      disposeAppearance = applyAppearance(root, next)
    })
  } catch (error) {
    console.error('[ipc] appearance:settingsChanged no disponible', error)
  }
  await waitForFont(appearance.font)

  // Estado del piano MIDI de toda la app (barra lateral y Ajustes): un solo acceso.
  const midiConnection = createMidiConnectionStore()

  createRoot(container).render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <I18nSettingsProvider initial={settings}>
          <MidiConnectionContext value={midiConnection}>
            <RouterProvider router={router} />
          </MidiConnectionContext>
        </I18nSettingsProvider>
      </I18nextProvider>
    </StrictMode>
  )
}

const container = document.getElementById('root')
if (!container) throw new Error('No se encuentra el elemento #root')
void bootstrap(container)
