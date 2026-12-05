import { describe, expect, it, vi } from 'vitest'
import { SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { DEFAULT_NS, createI18n } from './index'

describe('createI18n', () => {
  it.each(SUPPORTED_LOCALES)('crea una instancia nueva e inicializada en %s', (locale) => {
    const a = createI18n(locale)
    const b = createI18n(locale)
    expect(a).not.toBe(b)
    expect(a.isInitialized).toBe(true)
    expect(a.language).toBe(locale)
    expect(a.options.defaultNS).toBe(DEFAULT_NS)
  })

  it.each([
    ['es', 'Versión', 'Ajustes'],
    ['en-GB', 'Version', 'Settings']
  ] as const)(
    'traduce en %s con el namespace por defecto y con otros',
    (locale, version, title) => {
      const i18n = createI18n(locale)
      expect(i18n.t('version')).toBe(version)
      expect(i18n.t('settings:title')).toBe(title)
    }
  )

  it('cambiar el idioma de una instancia no afecta a otra', async () => {
    const a = createI18n('es')
    const b = createI18n('es')
    await a.changeLanguage('en-GB')
    expect(a.t('version')).toBe('Version')
    expect(b.t('version')).toBe('Versión')
  })

  it('con onMissingKey, una clave que falta llega al manejador (los tests lanzan)', () => {
    const onMissingKey = vi.fn(() => {
      throw new Error('falta')
    })
    const i18n = createI18n('es', { onMissingKey })
    const dynamicKey = 'noExiste' as 'version'
    expect(() => i18n.t(dynamicKey)).toThrow('falta')
    expect(onMissingKey).toHaveBeenCalledWith(['es'], 'common', 'noExiste')
  })

  it('sin onMissingKey, una clave que falta no lanza', () => {
    const i18n = createI18n('es')
    const dynamicKey = 'noExiste' as 'version'
    expect(i18n.t(dynamicKey)).toBe('noExiste')
  })
})
