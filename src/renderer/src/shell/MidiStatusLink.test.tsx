import { act, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

function sidebar(name = 'Principal'): HTMLElement {
  return screen.getByRole('navigation', { name })
}

describe('estado del piano en la barra lateral (SONA-23, CA3)', () => {
  it('muestra "No conectado" y se actualiza al conectar y desconectar, sin mover el foco', async () => {
    const access = createFakeMidiInputAccess()
    renderWithRouter('/library', { midi: createTestMidiStore(access) })
    const nav = sidebar()
    expect(
      await within(nav).findByRole('link', { name: 'Piano MIDI: No conectado' })
    ).toBeInTheDocument()
    // El estado inicial no se anuncia.
    const status = within(nav).getByRole('status')
    expect(status).toBeEmptyDOMElement()
    const focused = document.activeElement

    act(() => access.connect('fp30x', 'FP-30X'))
    expect(within(nav).getByRole('link', { name: 'Piano MIDI: FP-30X' })).toBeInTheDocument()
    expect(within(nav).getByText('FP-30X')).toBeInTheDocument()
    expect(status).toHaveTextContent('Piano conectado: FP-30X')
    expect(document.activeElement).toBe(focused)

    act(() => access.disconnect('fp30x'))
    expect(within(nav).getByRole('link', { name: 'Piano MIDI: No conectado' })).toBeInTheDocument()
    expect(status).toHaveTextContent('Piano desconectado: FP-30X')
    expect(document.activeElement).toBe(focused)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('con el piano ya conectado al arrancar, muestra su nombre sin anunciarlo', async () => {
    const access = createFakeMidiInputAccess([{ id: 'fp30x', name: 'FP-30X' }])
    renderWithRouter('/library', { midi: createTestMidiStore(access) })
    expect(
      await within(sidebar()).findByRole('link', { name: 'Piano MIDI: FP-30X' })
    ).toBeInTheDocument()
    expect(within(sidebar()).getByRole('status')).toBeEmptyDOMElement()
  })

  it.each([
    ['es', 'Piano MIDI: Web MIDI no disponible', 'Principal'],
    ['en-GB', 'MIDI piano: Web MIDI not available', 'Main']
  ] as const)('sin Web MIDI lo dice (%s)', async (locale, name, navName) => {
    renderWithRouter('/library', { locale })
    expect(await within(sidebar(navName)).findByRole('link', { name })).toBeInTheDocument()
  })

  it('con el permiso denegado lo dice', async () => {
    const midi = createTestMidiStore(() =>
      Promise.reject(new DOMException('denegado', 'NotAllowedError'))
    )
    renderWithRouter('/library', { midi })
    expect(
      await within(sidebar()).findByRole('link', { name: 'Piano MIDI: Permiso de MIDI denegado' })
    ).toBeInTheDocument()
  })
})
