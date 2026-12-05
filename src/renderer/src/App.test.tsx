import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { App } from './App'
import { renderWithProviders } from './test/render'
import { createSonaMock, err, ok } from './test/sonaMock'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

describe('App', () => {
  it('muestra la versión que devuelve window.sona', async () => {
    const getVersion = vi.fn(() => Promise.resolve(ok('0.1.0')))
    vi.stubGlobal('sona', createSonaMock({ app: { getVersion } }))

    renderWithProviders(<App />)

    expect(screen.getByRole('heading', { name: 'Sona' })).toBeInTheDocument()
    expect(await screen.findByText('0.1.0')).toBeInTheDocument()
    expect(getVersion).toHaveBeenCalledWith()
  })

  describe.each([
    ['es', 'Versión', 'Algo ha fallado. Vuelve a intentarlo.', 'no disponible', 'disponible'],
    ['en-GB', 'Version', 'Something went wrong. Please try again.', 'not available', 'available']
  ] as const)('en %s', (locale, versionLabel, generic, unavailable, available) => {
    it('traduce el error del sobre y no muestra el message técnico', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal(
        'sona',
        createSonaMock({ app: { getVersion: () => Promise.resolve(err('INTERNAL')) } })
      )

      renderWithProviders(<App />, { locale })

      expect(screen.getByText(versionLabel)).toBeInTheDocument()
      expect(await screen.findByText(generic)).toBeInTheDocument()
      expect(screen.queryByText(/mock/)).not.toBeInTheDocument()
      expect(consoleError).toHaveBeenCalled()
    })

    it('muestra el mensaje genérico si el puente rechaza la promesa', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      // Sin sustituciones: el mock rechaza "sin mock para app:getVersion".
      vi.stubGlobal('sona', createSonaMock())

      renderWithProviders(<App />, { locale })

      expect(await screen.findByText(generic)).toBeInTheDocument()
    })

    it('indica si Web MIDI está disponible', async () => {
      vi.stubGlobal(
        'sona',
        createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
      )
      const { unmount } = renderWithProviders(<App />, { locale })
      expect(screen.getByText('Web MIDI')).toBeInTheDocument()
      expect(screen.getByText(unavailable)).toBeInTheDocument()
      await screen.findByText('0.1.0')
      unmount()

      Object.defineProperty(navigator, 'requestMIDIAccess', {
        value: () => Promise.reject(new Error('no se usa')),
        configurable: true
      })
      renderWithProviders(<App />, { locale })
      expect(screen.getByText(available)).toBeInTheDocument()
      await screen.findByText('0.1.0')
    })
  })

  it.each(SUPPORTED_LOCALES)('monta el selector de idioma (%s)', async (locale) => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
    )
    renderWithProviders(<App />, { locale })
    expect(
      screen.getByRole('combobox', { name: locale === 'es' ? 'Idioma' : 'Language' })
    ).toBeInTheDocument()
    await screen.findByText('0.1.0')
  })
})
