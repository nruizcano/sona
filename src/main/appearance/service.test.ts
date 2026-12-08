import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE, type Appearance } from '@shared/ui/appearance'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import {
  APPEARANCE_SETTING_KEYS,
  readAppearance,
  readStartupAppearance,
  writeAppearance
} from './preferences'
import { createAppearanceService } from './service'

describe('preferencias de apariencia (ADR 0014 D6)', () => {
  it('las claves son las de D6', () => {
    expect(Object.values(APPEARANCE_SETTING_KEYS).sort()).toEqual(
      [
        'ui.theme',
        'ui.contrast',
        'ui.textSize',
        'ui.textWeight',
        'ui.font',
        'ui.controlSize',
        'ui.motion',
        'ui.textSpacing'
      ].sort()
    )
  })

  it('sin nada guardado, los valores por defecto', () => {
    expect(readAppearance(createMemorySettingsStore())).toEqual(DEFAULT_APPEARANCE)
  })

  it('lee lo guardado y sustituye solo los valores no válidos', () => {
    const store = createMemorySettingsStore({
      'ui.theme': 'dark',
      'ui.textSize': '150',
      'ui.font': 'comic-sans',
      'ui.motion': ''
    })
    expect(readAppearance(store)).toEqual({
      ...DEFAULT_APPEARANCE,
      theme: 'dark',
      textSize: '150'
    })
  })

  it('lee el espaciado del texto y, si está roto, usa `normal` (SONA-44)', () => {
    expect(readAppearance(createMemorySettingsStore({ 'ui.textSpacing': 'wide' }))).toEqual({
      ...DEFAULT_APPEARANCE,
      textSpacing: 'wide'
    })
    for (const broken of ['extra-wide', '', 'WIDE']) {
      const store = createMemorySettingsStore({ 'ui.textSpacing': broken, 'ui.theme': 'dark' })
      expect(readAppearance(store)).toEqual({ ...DEFAULT_APPEARANCE, theme: 'dark' })
    }
  })

  it('guarda el espaciado del texto en `ui.textSpacing`', () => {
    const store = createMemorySettingsStore()
    const set = vi.spyOn(store, 'set')
    writeAppearance(store, { textSpacing: 'wide' })
    expect(set).toHaveBeenCalledExactlyOnceWith({ 'ui.textSpacing': 'wide' })
    expect(readAppearance(store).textSpacing).toBe('wide')
  })

  it('guarda solo los campos del cambio, como texto', () => {
    const store = createMemorySettingsStore()
    const set = vi.spyOn(store, 'set')
    writeAppearance(store, { contrast: 'high', textSize: '200' })
    expect(set).toHaveBeenCalledExactlyOnceWith({ 'ui.contrast': 'high', 'ui.textSize': '200' })
    writeAppearance(store, {})
    expect(set).toHaveBeenCalledOnce()
  })

  it('al arrancar, si el almacén falla, los valores por defecto', () => {
    const broken: SettingsStore = {
      get: () => {
        throw new Error('BD rota')
      },
      set: () => undefined,
      remove: () => undefined
    }
    expect(readStartupAppearance(broken)).toEqual(DEFAULT_APPEARANCE)
  })
})

describe('servicio de apariencia', () => {
  it('setSettings guarda, devuelve los ajustes completos y avisa del cambio', () => {
    const store = createMemorySettingsStore()
    const onChange = vi.fn<(settings: Appearance, previous: Appearance) => void>()
    const service = createAppearanceService({ store, onChange })
    const next = service.setSettings({ theme: 'light', controlSize: 'large' })
    const expected = { ...DEFAULT_APPEARANCE, theme: 'light', controlSize: 'large' }
    expect(next).toEqual(expected)
    expect(service.getSettings()).toEqual(expected)
    expect(store.get('ui.theme')).toBe('light')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(expected, DEFAULT_APPEARANCE)
  })

  it('no avisa si el cambio no modifica nada', () => {
    const onChange = vi.fn()
    const service = createAppearanceService({
      store: createMemorySettingsStore({ 'ui.theme': 'dark' }),
      onChange
    })
    service.setSettings({ theme: 'dark' })
    service.setSettings({})
    expect(onChange).not.toHaveBeenCalled()
  })

  it('si guardar falla, lanza y no avisa', () => {
    const onChange = vi.fn()
    const store: SettingsStore = {
      get: () => undefined,
      set: () => {
        throw new Error('disco lleno')
      },
      remove: () => undefined
    }
    const service = createAppearanceService({ store, onChange })
    expect(() => service.setSettings({ theme: 'dark' })).toThrow('disco lleno')
    expect(onChange).not.toHaveBeenCalled()
  })
})
