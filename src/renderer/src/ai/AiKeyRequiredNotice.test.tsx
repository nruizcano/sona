import { screen, waitFor } from '@testing-library/react'
import { useId } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AiKeyStatus } from '@shared/ai/apiKey'
import type { SonaApi } from '@shared/ipc/api'
import { routes as appRoutes } from '../router/routes'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { Button } from '../ui/Button'
import { AiKeyRequiredNotice } from './AiKeyRequiredNotice'
import { useAiKeyStatus } from './useAiKeyStatus'

/** Función de IA de ejemplo: el patrón que seguirán las reales (H-070 CA3). */
function FakeAiFeature(): React.JSX.Element {
  const { configured } = useAiKeyStatus()
  const noticeId = useId()
  return (
    <main>
      <h1>Ficha</h1>
      <Button
        disabled={configured !== true}
        aria-describedby={configured === false ? noticeId : undefined}
      >
        Generar con IA
      </Button>
      {configured === false && <AiKeyRequiredNotice id={noticeId} />}
    </main>
  )
}

const routes = [{ path: '/demo', element: <FakeAiFeature /> }, ...appRoutes]

function renderDemo(
  getKeyStatus: SonaApi['ai']['getKeyStatus'],
  locale: 'es' | 'en-GB' = 'es'
): ReturnType<typeof renderWithRouter> {
  vi.stubGlobal('sona', createSonaMock({ ai: { getKeyStatus } }))
  return renderWithRouter('/demo', { routes, locale })
}

describe('AiKeyRequiredNotice y useAiKeyStatus (H-070 CA3)', () => {
  it('sin clave, la función queda desactivada, explica por qué y enlaza a Ajustes › IA', async () => {
    const status: AiKeyStatus = { configured: false, source: null }
    const { user, router } = renderDemo(() => Promise.resolve(ok(status)))
    const link = await screen.findByRole('link', { name: 'Ir a Ajustes › IA' })
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(
      'Para usar la IA, añade tu clave de la API de Claude en Ajustes.'
    )
    await expectNoAxeViolations(document.body)

    await user.click(link)
    expect(router.state.location.pathname).toBe('/settings/ai')
  })

  it('con clave, la función está activa y no hay aviso', async () => {
    const status: AiKeyStatus = { configured: true, source: 'stored' }
    renderDemo(() => Promise.resolve(ok(status)))
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    await waitFor(() => expect(button).toBeEnabled())
    expect(screen.queryByRole('link', { name: /Ajustes/ })).not.toBeInTheDocument()
  })

  it('mientras carga o si falla, la función sigue desactivada pero no culpa a la clave', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderDemo(() => Promise.reject(new Error('puente')))
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    expect(button).toBeDisabled()
    await waitFor(() => expect(consoleError).toHaveBeenCalled())
    expect(button).toBeDisabled()
    expect(screen.queryByRole('link', { name: /Ajustes › IA/ })).not.toBeInTheDocument()
  })

  it('un error del sobre se trata igual que un fallo', async () => {
    renderDemo(() => Promise.resolve(err('INTERNAL')))
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    // Se espera a que llegue la respuesta (el estado deja de ser `loading`).
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(button).toBeDisabled()
    expect(screen.queryByRole('link', { name: /Ajustes › IA/ })).not.toBeInTheDocument()
  })

  it('en en-GB', async () => {
    const status: AiKeyStatus = { configured: false, source: null }
    renderDemo(() => Promise.resolve(ok(status)), 'en-GB')
    expect(await screen.findByRole('link', { name: 'Go to Settings › AI' })).toBeInTheDocument()
    expect(screen.getByText('To use AI, add your Claude API key in Settings.')).toBeInTheDocument()
  })
})
