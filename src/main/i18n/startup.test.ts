import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '@shared/i18n/locales'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import { startI18n } from './startup'

function start(store: SettingsStore, system: readonly string[]) {
  const setChromiumLanguage = vi.fn<(locale: Locale) => void>()
  const runtime = startI18n({ store, getSystemLanguages: () => system, setChromiumLanguage })
  return { runtime, setChromiumLanguage }
}

describe('startI18n (ADR 0012 D3)', () => {
  it('sin preferencia, usa el idioma del sistema y fija --lang con él', () => {
    const { runtime, setChromiumLanguage } = start(createMemorySettingsStore(), ['es-ES', 'en-GB'])
    expect(runtime.initialLocale).toBe('es')
    expect(setChromiumLanguage).toHaveBeenCalledExactlyOnceWith('es')
    expect(runtime.i18n.language).toBe('es')
    expect(runtime.service.getEffectiveLocale()).toBe('es')
  })

  it('la preferencia guardada manda sobre el sistema', () => {
    const store = createMemorySettingsStore({ 'ui.locale': 'en-GB' })
    const { runtime, setChromiumLanguage } = start(store, ['es-ES'])
    expect(setChromiumLanguage).toHaveBeenCalledWith('en-GB')
    expect(runtime.i18n.language).toBe('en-GB')
  })

  it('si no se pueden leer los ajustes, arranca con el idioma del sistema', () => {
    const broken: SettingsStore = {
      get: () => {
        throw new Error('disco')
      },
      set: () => undefined,
      remove: () => undefined
    }
    const { runtime } = start(broken, ['en-US'])
    expect(runtime.initialLocale).toBe('en-GB')
  })

  it('al cambiar el idioma desde el renderer cambia también la instancia de main', async () => {
    const { runtime, setChromiumLanguage } = start(createMemorySettingsStore(), ['es-ES'])
    await runtime.service.setSettings({ localePreference: 'en-GB' })
    expect(runtime.i18n.language).toBe('en-GB')
    // --lang solo se fija al arrancar.
    expect(setChromiumLanguage).toHaveBeenCalledOnce()
  })
})
