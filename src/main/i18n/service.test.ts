import { describe, expect, it, vi } from 'vitest'
import { createMemorySettingsStore } from '../settings/store'
import { createI18nService } from './service'

const SPANISH_SYSTEM = ['es-ES', 'en-GB', 'de-DE']

function setup(initial: Record<string, string> = {}, system = SPANISH_SYSTEM) {
  const store = createMemorySettingsStore(initial)
  const onLocaleChange = vi.fn()
  const service = createI18nService({
    store,
    getSystemLanguages: () => system,
    initialLocale: 'es',
    onLocaleChange
  })
  return { store, service, onLocaleChange }
}

describe('createI18nService (ADR 0012 D3 y D4)', () => {
  it('getSettings devuelve preferencias, idioma efectivo e idiomas del sistema', () => {
    const { service } = setup()
    expect(service.getSettings()).toEqual({
      localePreference: 'system',
      effectiveLocale: 'es',
      systemLanguages: ['es-ES', 'en-GB', 'de-DE'],
      noteNaming: 'solfege',
      chordNaming: 'american'
    })
    expect(service.getEffectiveLocale()).toBe('es')
  })

  it('devuelve una copia de los idiomas del sistema (se puede clonar por IPC)', () => {
    const system = Object.freeze(['es-ES'])
    const { service } = setup({}, system as string[])
    const settings = service.getSettings()
    expect(settings.systemLanguages).not.toBe(system)
    expect(structuredClone(settings)).toEqual(settings)
  })

  it('cambiar a en-GB guarda la preferencia, cambia el idioma y avisa', async () => {
    const { service, store, onLocaleChange } = setup()
    const settings = await service.setSettings({ localePreference: 'en-GB' })
    expect(settings).toMatchObject({ localePreference: 'en-GB', effectiveLocale: 'en-GB' })
    expect(store.get('ui.locale')).toBe('en-GB')
    expect(service.getEffectiveLocale()).toBe('en-GB')
    expect(onLocaleChange).toHaveBeenCalledExactlyOnceWith('en-GB')
  })

  it('volver a "system" recalcula con los idiomas del sistema', async () => {
    const { service, onLocaleChange } = setup()
    await service.setSettings({ localePreference: 'en-GB' })
    const settings = await service.setSettings({ localePreference: 'system' })
    expect(settings).toMatchObject({ localePreference: 'system', effectiveLocale: 'es' })
    expect(onLocaleChange).toHaveBeenLastCalledWith('es')
  })

  it('con un sistema sin español ni inglés, "system" da inglés británico', async () => {
    const { service } = setup({}, ['de-DE'])
    await service.setSettings({ localePreference: 'es' })
    const settings = await service.setSettings({ localePreference: 'system' })
    expect(settings.effectiveLocale).toBe('en-GB')
  })

  it('si el idioma efectivo no cambia, no avisa', async () => {
    const { service, onLocaleChange } = setup()
    await service.setSettings({ localePreference: 'es' })
    expect(onLocaleChange).not.toHaveBeenCalled()
  })

  it('cambiar la notación no toca el idioma', async () => {
    const { service, store, onLocaleChange } = setup()
    const settings = await service.setSettings({ noteNaming: 'letters', chordNaming: 'latin' })
    expect(settings).toMatchObject({
      localePreference: 'system',
      effectiveLocale: 'es',
      noteNaming: 'letters',
      chordNaming: 'latin'
    })
    expect(store.get('music.noteNaming')).toBe('letters')
    expect(onLocaleChange).not.toHaveBeenCalled()
  })

  it('si falla el guardado, lanza y el idioma no cambia', async () => {
    const { service, store, onLocaleChange } = setup()
    vi.spyOn(store, 'set').mockImplementation(() => {
      throw new Error('disco lleno')
    })
    await expect(service.setSettings({ localePreference: 'en-GB' })).rejects.toThrow('disco lleno')
    expect(service.getEffectiveLocale()).toBe('es')
    expect(onLocaleChange).not.toHaveBeenCalled()
  })

  it('getPreferences lee lo guardado', () => {
    const { service } = setup({ 'music.noteNaming': 'letters' })
    expect(service.getPreferences().noteNaming).toBe('letters')
  })
})
