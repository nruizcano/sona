import { act, screen, waitFor, within } from '@testing-library/react'
import { useId, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AiSpend } from '@shared/ai/spend'
import type { SonaApi } from '@shared/ipc/api'
import { routes as appRoutes } from '../router/routes'
import { SPEND } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { Button } from '../ui/Button'
import { AiPausedNotice } from './AiPausedNotice'
import { ANTHROPIC_CONSOLE_URLS } from './anthropicConsole'
import { useAiSpend, type AiPauseReason } from './useAiSpend'

const REACHED: AiSpend = {
  ...SPEND,
  monthUsd: 5.62,
  monthEur: 5.2,
  limitEur: 5,
  limitUsd: 5.4,
  limitReached: true
}

/**
 * Función de IA de ejemplo (el patrón que seguirán las reales, H-073 CA4): se
 * desactiva con la pausa por el límite y, si la pasarela responde
 * `CREDIT_EXHAUSTED`, con la pausa por saldo. El resto de la pantalla sigue.
 */
function FakeAiFeature(): React.JSX.Element {
  const { pauseReason } = useAiSpend()
  const [credit, setCredit] = useState(false)
  const reason: AiPauseReason | null = credit ? { kind: 'credit' } : pauseReason
  const noticeId = useId()
  return (
    <main>
      <h1>Ficha</h1>
      <Button
        disabled={reason !== null}
        aria-describedby={reason ? noticeId : undefined}
        onClick={() => setCredit(true)}
      >
        Generar con IA
      </Button>
      <Button>Editar a mano</Button>
      <AiPausedNotice reason={reason} id={noticeId} />
    </main>
  )
}

const routes = [{ path: '/demo', element: <FakeAiFeature /> }, ...appRoutes]

function renderDemo(
  ai: Partial<SonaApi['ai']>,
  locale: 'es' | 'en-GB' = 'es'
): ReturnType<typeof renderWithRouter> & { emit: (spend: AiSpend) => void } {
  let listener: ((spend: AiSpend) => void) | null = null
  const unsubscribe = vi.fn()
  vi.stubGlobal(
    'sona',
    createSonaMock({
      ai: {
        onSpendChanged: (callback) => {
          listener = callback
          return unsubscribe
        },
        ...ai
      }
    })
  )
  const result = renderWithRouter('/demo', { routes, locale })
  return { ...result, emit: (spend) => act(() => listener?.(spend)) }
}

/** La región viva de la pausa (la barra lateral tiene otra, la del piano). */
function pauseRegion(): HTMLElement {
  const region = within(screen.getByRole('main')).getByRole('status')
  return region
}

describe('AiPausedNotice y useAiSpend (H-073 CA4)', () => {
  it('sin pausa no hay aviso, pero la región viva ya está montada', async () => {
    const getSpend = vi.fn(() => Promise.resolve(ok(SPEND)))
    renderDemo({ getSpend })
    await waitFor(() => expect(getSpend).toHaveBeenCalled())
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    await waitFor(() => expect(button).toBeEnabled())
    expect(pauseRegion()).toBeEmptyDOMElement()
  })

  it('con el límite alcanzado, la IA se desactiva con el motivo y un enlace a Ajustes; el resto sigue', async () => {
    const { user, router } = renderDemo({ getSpend: () => Promise.resolve(ok(REACHED)) })
    const link = await screen.findByRole('link', { name: 'Ir a Ajustes › IA' })
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(
      /^Has llegado a tu límite mensual de gasto en IA \(5,00\s€\)\. Se reanudará el mes que viene o cuando subas el límite\. El resto de Sona sigue funcionando\.$/
    )
    expect(pauseRegion()).toHaveTextContent('Aviso: IA en pausa. Has llegado')
    expect(screen.getByRole('button', { name: 'Editar a mano' })).toBeEnabled()
    await expectNoAxeViolations(document.body)

    await user.click(link)
    expect(router.state.location.pathname).toBe('/settings/ai')
  })

  it('la pausa que llega con ai:spendChanged se anuncia en la región ya montada, y se levanta igual', async () => {
    const { emit } = renderDemo({ getSpend: () => Promise.resolve(ok(SPEND)) })
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    await waitFor(() => expect(button).toBeEnabled())
    const region = pauseRegion()

    emit(REACHED)
    expect(button).toBeDisabled()
    // Misma región (no se ha montado otra): el lector de pantalla anuncia el cambio.
    expect(pauseRegion()).toBe(region)
    expect(region).toHaveTextContent('IA en pausa.')

    emit({ ...REACHED, limitEur: 10, limitUsd: 10.8, limitReached: false })
    expect(button).toBeEnabled()
    expect(region).toBeEmptyDOMElement()
  })

  it('un evento anterior a la respuesta de getSpend gana (es más reciente)', async () => {
    let resolve: (value: Awaited<ReturnType<SonaApi['ai']['getSpend']>>) => void = () => {}
    const { emit } = renderDemo({
      getSpend: () =>
        new Promise((r) => {
          resolve = r
        })
    })
    emit(REACHED)
    await act(async () => {
      resolve(ok(SPEND))
      await Promise.resolve()
    })
    expect(screen.getByRole('button', { name: 'Generar con IA' })).toBeDisabled()
  })

  it('si no se puede leer el gasto, no bloquea (decide la pasarela)', async () => {
    const getSpend = vi.fn(() => Promise.resolve(err('INTERNAL')))
    renderDemo({ getSpend })
    await waitFor(() => expect(getSpend).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.getByRole('button', { name: 'Generar con IA' })).toBeEnabled()
  })

  it('sin saldo (CREDIT_EXHAUSTED) explica cómo recargar y enlaza a la consola', async () => {
    const { user } = renderDemo({ getSpend: () => Promise.resolve(ok(SPEND)) })
    const button = screen.getByRole('button', { name: 'Generar con IA' })
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    const region = pauseRegion()
    expect(region).toHaveTextContent('Tu cuenta de Anthropic se ha quedado sin saldo.')
    expect(
      within(region).getByRole('link', { name: /Recargar en la consola de Anthropic/ })
    ).toHaveAttribute('href', ANTHROPIC_CONSOLE_URLS.billing)
    await expectNoAxeViolations(document.body)
  })

  it('se da de baja del evento al desmontarse', async () => {
    const unsubscribe = vi.fn()
    vi.stubGlobal(
      'sona',
      createSonaMock({
        ai: {
          getSpend: () => Promise.resolve(ok(SPEND)),
          onSpendChanged: () => unsubscribe
        }
      })
    )
    const { unmount } = renderWithRouter('/demo', { routes })
    await screen.findByRole('button', { name: 'Generar con IA' })
    unmount()
    expect(unsubscribe).toHaveBeenCalledOnce()
  })

  it('en en-GB', async () => {
    renderDemo({ getSpend: () => Promise.resolve(ok(REACHED)) }, 'en-GB')
    expect(await screen.findByRole('link', { name: 'Go to Settings › AI' })).toBeInTheDocument()
    expect(pauseRegion()).toHaveTextContent(
      'AI paused. You have reached your monthly AI spending limit (€5.00).'
    )
  })
})
