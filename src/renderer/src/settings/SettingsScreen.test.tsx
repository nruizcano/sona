import { act, screen, within } from '@testing-library/react'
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
    expect(within(main).getByText('FP-30X')).toBeInTheDocument()

    act(() => access.disconnect('fp30x'))
    expect(within(main).queryByText('FP-30X')).not.toBeInTheDocument()
    expect(within(main).getByText('No conectado')).toBeInTheDocument()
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

  describe.each([
    {
      locale: 'es',
      opens: '(se abre en el navegador)',
      tagline: 'Tu mano derecha al piano: arregla, toca, aprende',
      description:
        'Sona es una app de escritorio que te ayuda a arreglar covers a piano y aprender canciones: reúne la ficha de cada canción, convierte en partitura lo que tocas en tu piano y te deja preguntar al asistente cuando lo necesites.',
      sourcesTitle: 'Fuentes de datos',
      license: 'Licencia CC BY-SA 4.0',
      lyrics:
        /^Las letras se muestran solo para tu uso personal\. No las compartas ni las publiques/
    },
    {
      locale: 'en-GB',
      opens: '(opens in your browser)',
      tagline: 'Your right hand at the piano: arrange, play, learn',
      description:
        'Sona is a desktop app that helps you arrange piano covers and learn songs: it puts together a profile of each song, turns what you play on your piano into a score and lets you ask the assistant whenever you need to.',
      sourcesTitle: 'Data sources',
      license: 'CC BY-SA 4.0 licence',
      lyrics: /^Lyrics are shown for your personal use only\. Do not share or publish them/
    }
  ] as const)('identidad y créditos en $locale', (texts) => {
    function renderAbout(): void {
      vi.stubGlobal(
        'sona',
        createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
      )
      renderWithRouter('/settings/about', { locale: texts.locale })
    }

    it('muestra el nombre, el eslogan, la descripción y la versión', async () => {
      renderAbout()
      expect(await screen.findByText('0.1.0')).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 2, name: 'Sona' })).toBeInTheDocument()
      expect(screen.getByText(texts.tagline)).toBeInTheDocument()
      expect(screen.getByText(texts.description)).toBeInTheDocument()
    })

    it('acredita las fuentes con enlaces visibles que abren el navegador (CA1)', async () => {
      renderAbout()
      await screen.findByText('0.1.0')
      const section = screen.getByRole('region', { name: texts.sourcesTitle })
      const links = within(section).getAllByRole('link')
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        'https://getsongbpm.com',
        'https://musicbrainz.org',
        'https://lrclib.net',
        'https://www.wikipedia.org',
        'https://creativecommons.org/licenses/by-sa/4.0/'
      ])
      const names = ['GetSongBPM.com', 'MusicBrainz', 'LRCLIB', 'Wikipedia', texts.license]
      names.forEach((name, index) => {
        const link = links[index]
        // Nombre accesible con el aviso de que se abre en el navegador.
        expect(link).toHaveAccessibleName(`${name} ${texts.opens}`)
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noreferrer')
        // El nombre de la fuente es texto visible, no solo para lectores de pantalla.
        expect(within(link!).getByText(name)).not.toHaveClass('sr-only')
      })
    })

    it('avisa de que las letras son solo para uso personal (CA2) y pasa axe', async () => {
      renderAbout()
      await screen.findByText('0.1.0')
      expect(screen.getByText(texts.lyrics)).toBeInTheDocument()
      await expectNoAxeViolations(document.body, { region: true })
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

describe('Ajustes › Apariencia y accesibilidad', () => {
  it.each([
    ['es', 'Apariencia y accesibilidad', 'Tamaño del texto'],
    ['en-GB', 'Appearance and accessibility', 'Text size']
  ] as const)('monta los ajustes de apariencia (%s)', async (locale, title, textSize) => {
    renderWithRouter('/settings/appearance', { locale })
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: textSize })).toHaveValue('100')
    expect(screen.getAllByRole('combobox')).toHaveLength(7)
    await expectNoAxeViolations(document.body, { region: true })
  })
})
