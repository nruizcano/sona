import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { expectNoAxeViolations } from '../test/axe'
import { createFakeMidiInputAccess, createTestMidiStore } from '../test/midi'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

describe('Ajustes › Piano', () => {
  it('muestra el piano conectado y se actualiza al desconectarlo', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    renderWithRouter('/settings/piano', { midi: createTestMidiStore(access) })
    await screen.findByRole('heading', { level: 1, name: 'Piano' })
    const main = screen.getByRole('main')
    expect(main).toHaveTextContent('FP-30X')

    act(() => access.disconnect('fp30x'))
    expect(main).not.toHaveTextContent('FP-30X')
    expect(main).toHaveTextContent('No conectado')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('indica si Web MIDI está disponible', async () => {
    const { unmount } = renderWithRouter('/settings/piano')
    await screen.findByRole('heading', { level: 1, name: 'Piano' })
    expect(screen.getByRole('main')).toHaveTextContent('Web MIDIno disponible')
    unmount()

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: () => Promise.reject(new Error('no se usa')),
      configurable: true
    })
    renderWithRouter('/settings/piano', {
      midi: createTestMidiStore(createFakeMidiInputAccess())
    })
    await screen.findByRole('heading', { level: 1, name: 'Piano' })
    expect(screen.getByRole('main')).toHaveTextContent('Web MIDIdisponible')
    expect(
      screen.getByText('Conecta el piano por USB y enciéndelo. Sona lo detecta sin reiniciar.')
    ).toBeInTheDocument()
  })
})

describe('Ajustes › Acerca de', () => {
  it('muestra la versión que devuelve window.sona', async () => {
    const getVersion = vi.fn(() => Promise.resolve(ok('0.1.0')))
    vi.stubGlobal('sona', createSonaMock({ app: { getVersion } }))
    renderWithRouter('/settings/about')
    expect(await screen.findByText('0.1.0')).toBeInTheDocument()
    expect(getVersion).toHaveBeenCalledWith()
  })

  describe.each([
    ['es', 'Versión', 'Algo ha fallado. Vuelve a intentarlo.'],
    ['en-GB', 'Version', 'Something went wrong. Please try again.']
  ] as const)('en %s', (locale, versionLabel, generic) => {
    it('traduce el error del sobre y no muestra el message técnico', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal(
        'sona',
        createSonaMock({ app: { getVersion: () => Promise.resolve(err('INTERNAL')) } })
      )
      renderWithRouter('/settings/about', { locale })
      expect(await screen.findByText(versionLabel)).toBeInTheDocument()
      expect(await screen.findByText(generic)).toBeInTheDocument()
      expect(screen.queryByText(/mock/)).not.toBeInTheDocument()
      expect(consoleError).toHaveBeenCalled()
    })

    it('muestra el mensaje genérico si el puente rechaza la promesa', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      // Sin sustituciones: el mock rechaza "sin mock para app:getVersion".
      vi.stubGlobal('sona', createSonaMock())
      renderWithRouter('/settings/about', { locale })
      expect(await screen.findByText(generic)).toBeInTheDocument()
    })
  })
})

describe('Ajustes › Idioma', () => {
  it.each(SUPPORTED_LOCALES)('monta el selector de idioma (%s)', async (locale) => {
    renderWithRouter('/settings/language', { locale })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: locale === 'es' ? 'Idioma' : 'Language'
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: locale === 'es' ? 'Idioma' : 'Language' })
    ).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })
})

describe('Ajustes › secciones sin contenido todavía', () => {
  it.each([
    ['ai', 'IA'],
    ['appearance', 'Apariencia y accesibilidad']
  ])('/settings/%s lo dice', async (section, title) => {
    renderWithRouter(`/settings/${section}`)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText('Esta sección todavía no está disponible.')).toBeInTheDocument()
  })
})
