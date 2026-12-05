import { describe, expect, it, vi } from 'vitest'
import type { I18nSettings } from '@shared/i18n/schema'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { fallbackI18nSettings, loadI18nSettings } from './loadSettings'

const fromMain: I18nSettings = {
  localePreference: 'en-GB',
  effectiveLocale: 'en-GB',
  systemLanguages: ['es-ES'],
  noteNaming: 'letters',
  chordNaming: 'american'
}

describe('loadI18nSettings', () => {
  it('devuelve lo que dice main', async () => {
    const api = createSonaMock({ i18n: { getSettings: () => Promise.resolve(ok(fromMain)) } })
    await expect(loadI18nSettings(api, ['es-ES'])).resolves.toEqual(fromMain)
  })

  it('si main devuelve un error, usa el idioma del navegador', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const api = createSonaMock({ i18n: { getSettings: () => Promise.resolve(err('INTERNAL')) } })
    await expect(loadI18nSettings(api, ['de-DE', 'en-US'])).resolves.toEqual({
      localePreference: 'system',
      effectiveLocale: 'en-GB',
      systemLanguages: ['de-DE', 'en-US'],
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
    expect(consoleError).toHaveBeenCalled()
  })

  it('si el puente rechaza la promesa, no bloquea el arranque', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const settings = await loadI18nSettings(createSonaMock(), ['es', 'es-ES'])
    expect(settings.effectiveLocale).toBe('es')
  })
})

describe('fallbackI18nSettings', () => {
  it('sin idiomas reconocidos usa FALLBACK_LOCALE (en-GB)', () => {
    expect(fallbackI18nSettings(['de-DE']).effectiveLocale).toBe('en-GB')
    expect(fallbackI18nSettings([]).effectiveLocale).toBe('en-GB')
  })
})
