import { describe, expect, it } from 'vitest'
import {
  AppearanceSettingsPatchSchema,
  AppearanceSettingsSchema,
  DEFAULT_APPEARANCE,
  WINDOW_BACKGROUND,
  windowBackground
} from './appearance'

describe('ajustes de apariencia (ADR 0014 D6)', () => {
  it('los valores por defecto cumplen el esquema y son los de D6', () => {
    expect(AppearanceSettingsSchema.parse(DEFAULT_APPEARANCE)).toEqual({
      theme: 'system',
      contrast: 'system',
      textSize: '100',
      textWeight: 'normal',
      font: 'segoe',
      controlSize: 'normal',
      motion: 'system',
      textSpacing: 'normal'
    })
  })

  it('el cambio y los ajustes tienen los mismos campos', () => {
    expect(Object.keys(AppearanceSettingsPatchSchema.shape).sort()).toEqual(
      Object.keys(AppearanceSettingsSchema.shape).sort()
    )
  })

  it('el tamaño de texto va de 100 a 200 en cinco niveles', () => {
    expect(AppearanceSettingsSchema.shape.textSize.options).toEqual([
      '100',
      '125',
      '150',
      '175',
      '200'
    ])
  })
})

describe('WINDOW_BACKGROUND (ADR 0014 D5)', () => {
  it('es el fondo de cada juego de "Colores por rol" (estilo-visual.md)', () => {
    expect(WINDOW_BACKGROUND).toEqual({
      standard: { light: '#F5F5F5', dark: '#0A0A0A' },
      high: { light: '#FFFFFF', dark: '#000000' }
    })
    expect(windowBackground('dark', 'high')).toBe('#000000')
    expect(windowBackground('light', 'standard')).toBe('#F5F5F5')
  })

  it('son colores hexadecimales de 6 cifras (formato de backgroundColor)', () => {
    for (const set of Object.values(WINDOW_BACKGROUND)) {
      for (const color of Object.values(set)) expect(color).toMatch(/^#[0-9A-F]{6}$/)
    }
  })
})
