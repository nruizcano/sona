import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { GENERIC_ERROR_TEXT } from './lib/errorMessages'
import { createSonaMock, err, ok } from './test/sonaMock'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

describe('App', () => {
  it('muestra la versión que devuelve window.sona', async () => {
    const getVersion = vi.fn(() => Promise.resolve(ok('0.1.0')))
    vi.stubGlobal('sona', createSonaMock({ app: { getVersion } }))

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Sona' })).toBeInTheDocument()
    expect(await screen.findByText('0.1.0')).toBeInTheDocument()
    expect(getVersion).toHaveBeenCalledWith()
  })

  it('traduce el error del sobre y no muestra el message técnico', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(err('INTERNAL')) } })
    )

    render(<App />)

    expect(await screen.findByText(GENERIC_ERROR_TEXT)).toBeInTheDocument()
    expect(screen.queryByText(/mock/)).not.toBeInTheDocument()
    expect(consoleError).toHaveBeenCalled()
  })

  it('muestra el mensaje genérico si el puente rechaza la promesa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // Sin sustituciones: el mock rechaza "sin mock para app:getVersion".
    vi.stubGlobal('sona', createSonaMock())

    render(<App />)

    expect(await screen.findByText(GENERIC_ERROR_TEXT)).toBeInTheDocument()
  })

  it('indica si Web MIDI está disponible', async () => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } })
    )
    const { unmount } = render(<App />)
    expect(screen.getByText('no disponible')).toBeInTheDocument()
    await screen.findByText('0.1.0')
    unmount()

    Object.defineProperty(navigator, 'requestMIDIAccess', {
      value: () => Promise.reject(new Error('no se usa')),
      configurable: true
    })
    render(<App />)
    expect(screen.getByText('disponible')).toBeInTheDocument()
    await screen.findByText('0.1.0')
  })
})
