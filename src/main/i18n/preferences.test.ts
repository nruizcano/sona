import { describe, expect, it, vi } from 'vitest'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import {
  I18N_SETTING_KEYS,
  readI18nPreferences,
  readStartupLocalePreference,
  writeI18nPreferences
} from './preferences'

describe('preferencias de idioma en settings (ADR 0012 D2)', () => {
  it('usa las claves de la tabla de preferencias', () => {
    expect(I18N_SETTING_KEYS).toEqual({
      localePreference: 'ui.locale',
      noteNaming: 'music.noteNaming',
      chordNaming: 'music.chordNaming'
    })
  })

  it('sin nada guardado devuelve los valores por defecto', () => {
    expect(readI18nPreferences(createMemorySettingsStore())).toEqual({
      localePreference: 'system',
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
  })

  it('lee los valores guardados', () => {
    const store = createMemorySettingsStore({
      'ui.locale': 'en-GB',
      'music.noteNaming': 'letters',
      'music.chordNaming': 'latin'
    })
    expect(readI18nPreferences(store)).toEqual({
      localePreference: 'en-GB',
      noteNaming: 'letters',
      chordNaming: 'latin'
    })
  })

  it('un valor no válido se sustituye por el de por defecto', () => {
    const store = createMemorySettingsStore({
      'ui.locale': 'de',
      'music.noteNaming': 'SOLFEGE',
      'music.chordNaming': ''
    })
    expect(readI18nPreferences(store)).toEqual({
      localePreference: 'system',
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
  })

  it('guarda solo los campos que vienen, en una sola escritura', () => {
    const store = createMemorySettingsStore({ 'music.noteNaming': 'letters' })
    const set = vi.spyOn(store, 'set')
    writeI18nPreferences(store, { localePreference: 'es', chordNaming: 'latin' })
    expect(set).toHaveBeenCalledExactlyOnceWith({ 'ui.locale': 'es', 'music.chordNaming': 'latin' })
    expect(readI18nPreferences(store)).toEqual({
      localePreference: 'es',
      noteNaming: 'letters',
      chordNaming: 'latin'
    })
  })

  it('sin campos no escribe', () => {
    const store = createMemorySettingsStore()
    const set = vi.spyOn(store, 'set')
    writeI18nPreferences(store, {})
    expect(set).not.toHaveBeenCalled()
  })

  it('al arrancar, si falla la lectura usa "system"', () => {
    const broken: SettingsStore = {
      get: () => {
        throw new Error('disco')
      },
      set: () => undefined,
      remove: () => undefined
    }
    expect(readStartupLocalePreference(broken)).toBe('system')
    expect(readStartupLocalePreference(createMemorySettingsStore({ 'ui.locale': 'es' }))).toBe('es')
  })
})
