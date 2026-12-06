import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Root } from './Root'
import { renderWithProviders } from './test/render'
import { createSonaMock, ok } from './test/sonaMock'

afterEach(() => {
  window.location.hash = ''
})

describe('Root', () => {
  it('muestra la app y, en desarrollo, el enlace a la página de muestra', async () => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
    )
    renderWithProviders(<Root />)
    expect(await screen.findByText('0.1.0')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Página de muestra de la interfaz (desarrollo)' })
    ).toHaveAttribute('href', '#ui-catalog')
  })

  it('abre la página de muestra con #ui-catalog', async () => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
    )
    renderWithProviders(<Root />)
    await screen.findByText('0.1.0')
    act(() => {
      window.location.hash = '#ui-catalog'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(
      await screen.findByRole(
        'heading',
        { level: 1, name: 'Página de muestra de la interfaz' },
        // Carga diferida (lazy): con toda la batería en paralelo tarda más de 1 s.
        { timeout: 10_000 }
      )
    ).toBeInTheDocument()
  })
})
