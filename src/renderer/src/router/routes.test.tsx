import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { expectNoAxeViolations } from '../test/axe'
import { createFakeMidiInputAccess, createTestMidiStore } from '../test/midi'
import { renderWithRouter } from '../test/router'
import { createSonaMock, ok } from '../test/sonaMock'

// P1 carga la librería al entrar: vacía en estos tests.
beforeEach(() => {
  vi.stubGlobal(
    'sona',
    createSonaMock({ songs: { list: () => Promise.resolve(ok({ songs: [] })) } })
  )
})

afterEach(() => {
  vi.unstubAllEnvs()
  document.title = ''
})

/** Ventana estrecha para el tamaño de texto: 400 px CSS son 25 rem (< 48). */
function stubNarrowWindow(): void {
  vi.stubGlobal('innerWidth', 400)
}

function sidebar(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Principal' })
}

describe('rutas de la app (ADR 0015 D3)', () => {
  it('/ es Inicio, sin redirigir (SONA-55)', async () => {
    const { router } = renderWithRouter('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: '¿Qué vas a tocar hoy?' })
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('/settings lleva a /settings/piano', async () => {
    const { router } = renderWithRouter('/settings')
    expect(await screen.findByRole('heading', { level: 1, name: 'Piano' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/piano')
  })

  it('una sección de Ajustes desconocida lleva a /settings/piano', async () => {
    const { router } = renderWithRouter('/settings/nope')
    expect(await screen.findByRole('heading', { level: 1, name: 'Piano' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/piano')
  })

  it('una ruta desconocida muestra "No encontrado" con enlace a Mi librería, sin redirigir', async () => {
    const { router, user } = renderWithRouter('/no/existe')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'No se ha encontrado esta pantalla' })
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/no/existe')
    // El armazón sigue ahí: se puede volver desde la barra o desde el enlace.
    expect(sidebar()).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Ir a Mi librería' }))
    expect(router.state.location.pathname).toBe('/library')
  })

  it('Descubrir no aparece en la barra (F4)', async () => {
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(within(sidebar()).queryByRole('link', { name: /descubrir/i })).not.toBeInTheDocument()
  })
})

describe('un solo scroll (SONA-51)', () => {
  // jsdom no calcula posiciones: se comprueba la clase que contiene los `sr-only`.
  it('<main> y la barra lateral contienen sus elementos absolutos', async () => {
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('main')).toHaveClass('relative', 'overflow-y-auto')
    expect(sidebar()).toHaveClass('relative', 'overflow-y-auto')
  })
})

describe('barra lateral (P0, H-001)', () => {
  it.each([
    ['Inicio', '/', '¿Qué vas a tocar hoy?', 'Inicio · Sona'],
    ['Mi librería', '/library', 'Mi librería', 'Mi librería · Sona'],
    ['Nueva', '/new', 'Nueva canción', 'Nueva canción · Sona'],
    ['Ajustes', '/settings/piano', 'Piano', 'Piano · Ajustes · Sona']
  ])(
    'con un clic en "%s" va a %s, la marca como activa y pasa el foco al <h1>',
    async (entry, pathname, heading, title) => {
      // Se empieza en una pantalla distinta de la de destino.
      const start = pathname === '/library' ? '/new' : '/library'
      const { router, user } = renderWithRouter(start)
      await screen.findByRole('heading', { level: 1 })

      await user.click(within(sidebar()).getByRole('link', { name: entry }))

      const h1 = await screen.findByRole('heading', { level: 1, name: heading })
      expect(router.state.location.pathname).toBe(pathname)
      expect(h1).toHaveFocus()
      expect(document.title).toBe(title)
      const links = within(sidebar()).getAllByRole('link')
      for (const link of links) {
        if (link.textContent === entry) expect(link).toHaveAttribute('aria-current', 'page')
        else expect(link).not.toHaveAttribute('aria-current')
      }
    }
  )

  it('la entrada activa sigue marcada en las rutas hijas (Ajustes en cualquier sección)', async () => {
    renderWithRouter('/settings/language')
    await screen.findByRole('heading', { level: 1, name: 'Idioma' })
    expect(within(sidebar()).getByRole('link', { name: 'Ajustes' })).toHaveAttribute(
      'aria-current',
      'page'
    )
  })

  it('en la primera carga el foco no se mueve', async () => {
    renderWithRouter('/')
    await screen.findByRole('heading', { level: 1, name: '¿Qué vas a tocar hoy?' })
    expect(document.body).toHaveFocus()
    expect(document.title).toBe('Inicio · Sona')
  })

  it('el estado del piano lleva a /settings/piano', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    const { router, user } = renderWithRouter('/library', { midi: createTestMidiStore(access) })
    const status = await within(sidebar()).findByRole('link', { name: 'Piano MIDI: FP-30X' })

    await user.click(status)

    expect(await screen.findByRole('heading', { level: 1, name: 'Piano' })).toHaveFocus()
    expect(router.state.location.pathname).toBe('/settings/piano')
  })

  it('la página de muestra solo aparece en desarrollo', async () => {
    vi.stubEnv('DEV', true)
    const { unmount } = renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(
      within(sidebar()).getByRole('link', { name: 'Página de muestra (desarrollo)' })
    ).toBeInTheDocument()
    unmount()

    vi.stubEnv('DEV', false)
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(
      within(sidebar()).queryByRole('link', { name: 'Página de muestra (desarrollo)' })
    ).not.toBeInTheDocument()
  })

  it('en inglés británico', async () => {
    renderWithRouter('/library', { locale: 'en-GB' })
    expect(await screen.findByRole('heading', { level: 1, name: 'My library' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const name of ['Home', 'My library', 'New', 'Settings']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
    }
    expect(within(nav).getByRole('link', { name: 'MIDI piano: Web MIDI not available' }))
  })

  it('sin infracciones de axe con la barra normal', async () => {
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(within(sidebar()).getByText('Mi librería')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('plegada a iconos en una ventana estrecha: nombre accesible y sin infracciones de axe', async () => {
    stubNarrowWindow()
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })

    const library = within(sidebar()).getByRole('link', { name: 'Mi librería' })
    expect(library).toHaveAttribute('aria-current', 'page')
    expect(library).toHaveAttribute('aria-label', 'Mi librería')
    // Solo el icono: el texto no se pinta.
    expect(within(sidebar()).queryByText('Mi librería')).not.toBeInTheDocument()
    expect(
      within(sidebar()).getByRole('link', { name: 'Piano MIDI: Web MIDI no disponible' })
    ).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('se pliega al subir el tamaño del texto aunque la ventana no cambie', async () => {
    vi.stubGlobal('innerWidth', 960)
    renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1 })
    expect(within(sidebar()).getByText('Mi librería')).toBeInTheDocument()

    // Al 200 %, la raíz mide 32 px: 960 px son 30 rem.
    const root = document.documentElement
    // MutationObserver avisa en una microtarea: act asíncrono.
    await act(async () => {
      root.style.fontSize = '32px'
      root.setAttribute('data-text-size', '200')
      await Promise.resolve()
    })
    expect(within(sidebar()).queryByText('Mi librería')).not.toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: 'Mi librería' })).toBeInTheDocument()

    await act(async () => {
      root.style.fontSize = ''
      root.removeAttribute('data-text-size')
      await Promise.resolve()
    })
  })
})

describe('Ajustes (P7)', () => {
  it('pasar de una sección a otra mueve el foco al <h1> de la sección', async () => {
    const { router, user } = renderWithRouter('/settings/piano')
    await screen.findByRole('heading', { level: 1, name: 'Piano' })
    const sections = screen.getByRole('navigation', { name: 'Secciones de Ajustes' })
    expect(within(sections).getByRole('link', { name: 'Piano' })).toHaveAttribute(
      'aria-current',
      'page'
    )

    await user.click(within(sections).getByRole('link', { name: 'Idioma' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Idioma' })).toHaveFocus()
    expect(router.state.location.pathname).toBe('/settings/language')
    expect(document.title).toBe('Idioma · Ajustes · Sona')
    expect(within(sections).getByRole('link', { name: 'Idioma' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(within(sections).getByRole('link', { name: 'Piano' })).not.toHaveAttribute(
      'aria-current'
    )
  })

  it('al entrar en Ajustes desde la barra (con redirección) el foco acaba en el <h1>', async () => {
    const { user } = renderWithRouter('/library')
    await screen.findByRole('heading', { level: 1, name: 'Mi librería' })
    await user.click(within(sidebar()).getByRole('link', { name: 'Ajustes' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Piano' })).toHaveFocus()
  })

  it('Acerca de muestra la versión', async () => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
    )
    renderWithRouter('/settings/about')
    await screen.findByRole('heading', { level: 1, name: 'Acerca de' })
    expect(await screen.findByText('0.1.0')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })
})
