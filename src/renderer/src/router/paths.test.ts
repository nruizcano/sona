import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS_SECTION, isSettingsSection, paths, SETTINGS_SECTIONS } from './paths'

describe('paths (ADR 0015 D3)', () => {
  it('construye las rutas sin cadenas sueltas', () => {
    expect(paths.home()).toBe('/')
    expect(paths.library()).toBe('/library')
    expect(paths.newSong()).toBe('/new')
    expect(paths.song('3f0c')).toBe('/library/songs/3f0c')
    expect(paths.arrangement('9a1b')).toBe('/library/arrangements/9a1b')
    expect(paths.settings()).toBe('/settings')
    expect(paths.settings('language')).toBe('/settings/language')
    expect(paths.uiCatalog()).toBe('/ui-catalog')
  })

  it('reconoce solo las secciones de Ajustes de la lista', () => {
    expect(SETTINGS_SECTIONS).toEqual(['piano', 'ai', 'appearance', 'language', 'backups', 'about'])
    expect(SETTINGS_SECTIONS).toContain(DEFAULT_SETTINGS_SECTION)
    expect(isSettingsSection('about')).toBe(true)
    expect(isSettingsSection('metronome')).toBe(false)
    expect(isSettingsSection(undefined)).toBe(false)
  })
})
