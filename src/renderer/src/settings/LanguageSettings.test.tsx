import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { I18nSettings, I18nSettingsPatch } from '@shared/i18n/schema'
import { renderWithProviders } from '../test/render'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { LanguageSettings } from './LanguageSettings'

const spanishSystem: I18nSettings = {
  localePreference: 'system',
  effectiveLocale: 'es',
  systemLanguages: ['es-ES', 'en-GB'],
  noteNaming: 'solfege',
  chordNaming: 'american'
}

/** `setSettings` simulado que aplica el cambio como haría `main`. */
function fakeSetSettings(current: I18nSettings) {
  return vi.fn((patch: I18nSettingsPatch) => {
    const next = { ...current, ...patch }
    const effectiveLocale = next.localePreference === 'system' ? 'es' : next.localePreference
    return Promise.resolve(ok({ ...next, effectiveLocale }))
  })
}

afterEach(() => {
  document.documentElement.lang = 'es'
})

describe('LanguageSettings', () => {
  it('ofrece el idioma del sistema, Español y English (UK)', () => {
    renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    const select = screen.getByRole('combobox', { name: 'Idioma' })
    const options = within(select).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Idioma del sistema (español)',
      'Español',
      'English (UK)'
    ])
    expect(select).toHaveValue('system')
    // Cada idioma en su propio idioma, marcado para los lectores de pantalla.
    expect(within(select).getByRole('option', { name: 'English (UK)' })).toHaveAttribute(
      'lang',
      'en-GB'
    )
  })

  it('en inglés, el idioma del sistema se nombra en inglés y no hay nombres de notas', () => {
    renderWithProviders(<LanguageSettings />, {
      locale: 'en-GB',
      settings: { localePreference: 'en-GB', systemLanguages: ['es-ES'] }
    })

    const select = screen.getByRole('combobox', { name: 'Language' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['System language (Spanish)', 'Español', 'English (UK)'])
    expect(select).toHaveValue('en-GB')
    expect(screen.queryByRole('combobox', { name: /note/i })).not.toBeInTheDocument()
  })

  it('en español ofrece "Nombres de las notas: do re mi / C D E"', () => {
    renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    const select = screen.getByRole('combobox', { name: 'Nombres de las notas' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['do re mi', 'C D E'])
    expect(select).toHaveValue('solfege')
  })

  it('al elegir English (UK) llama a setSettings y la pantalla cambia sin recargar', async () => {
    const user = userEvent.setup()
    const setSettings = fakeSetSettings(spanishSystem)
    vi.stubGlobal('sona', createSonaMock({ i18n: { setSettings } }))
    const { i18n } = renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English (UK)')

    expect(setSettings).toHaveBeenCalledExactlyOnceWith({ localePreference: 'en-GB' })
    const select = await screen.findByRole('combobox', { name: 'Language' })
    expect(select).toHaveValue('en-GB')
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /note/i })).not.toBeInTheDocument()
    expect(i18n.language).toBe('en-GB')
    expect(document.documentElement.lang).toBe('en-GB')
  })

  it('al volver al idioma del sistema usa el idioma efectivo que devuelve main', async () => {
    const user = userEvent.setup()
    const current: I18nSettings = { ...spanishSystem, localePreference: 'en-GB' }
    const setSettings = fakeSetSettings(current)
    vi.stubGlobal('sona', createSonaMock({ i18n: { setSettings } }))
    renderWithProviders(<LanguageSettings />, { locale: 'en-GB', settings: current })

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Language' }),
      'System language (Spanish)'
    )

    expect(setSettings).toHaveBeenCalledExactlyOnceWith({ localePreference: 'system' })
    expect(await screen.findByRole('combobox', { name: 'Idioma' })).toHaveValue('system')
    expect(document.documentElement.lang).toBe('es')
  })

  it('cambia los nombres de las notas', async () => {
    const user = userEvent.setup()
    const setSettings = fakeSetSettings(spanishSystem)
    vi.stubGlobal('sona', createSonaMock({ i18n: { setSettings } }))
    renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    const select = screen.getByRole('combobox', { name: 'Nombres de las notas' })
    await user.selectOptions(select, 'C D E')

    expect(setSettings).toHaveBeenCalledExactlyOnceWith({ noteNaming: 'letters' })
    expect(select).toHaveValue('letters')
  })

  it('si main devuelve un error, lo muestra traducido y no cambia el idioma', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'sona',
      createSonaMock({ i18n: { setSettings: () => Promise.resolve(err('INTERNAL')) } })
    )
    const { i18n } = renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English (UK)')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(i18n.language).toBe('es')
    expect(screen.getByRole('combobox', { name: 'Idioma' })).toHaveValue('system')
  })

  it('si el puente rechaza la promesa, muestra el mensaje genérico', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // Sin sustituciones: el mock rechaza "sin mock para i18n:setSettings".
    vi.stubGlobal('sona', createSonaMock())
    renderWithProviders(<LanguageSettings />, { settings: spanishSystem })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English (UK)')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
  })
})
