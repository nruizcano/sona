import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AiCostEstimate } from '@shared/ai/spend'
import type { SonaApi } from '@shared/ipc/api'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { Button } from '../ui/Button'
import {
  useExpensiveActionConfirm,
  type ExpensiveActionDecision
} from './useExpensiveActionConfirm'

const EXPENSIVE: AiCostEstimate = {
  typicalUsd: 0.15,
  typicalEur: 0.14,
  worstCaseUsd: 0.4,
  worstCaseEur: 0.37,
  expensive: true,
  calibrated: false,
  warnExpensive: true
}

/** Acción de IA de ejemplo: pide confirmación y muestra la decisión. */
function FakeAction({ promptChars }: { promptChars?: number }): React.JSX.Element {
  const expensive = useExpensiveActionConfirm('song.context', {
    title: '¿Generar el contexto con IA?',
    confirmLabel: 'Generar'
  })
  const [decision, setDecision] = useState<ExpensiveActionDecision | null>(null)
  return (
    <div>
      <Button
        loading={expensive.checking}
        onClick={() => {
          void expensive
            .confirm(promptChars === undefined ? undefined : { promptChars })
            .then(setDecision)
        }}
      >
        Generar contexto
      </Button>
      <Button
        onClick={() => {
          void expensive
            .confirmRequired({
              typicalUsd: 0.2,
              worstCaseUsd: 0.5,
              typicalEur: 0.19,
              worstCaseEur: 0.46
            })
            .then(setDecision)
        }}
      >
        Reintentar
      </Button>
      <output>{decision ? JSON.stringify(decision) : ''}</output>
      {expensive.dialog}
    </div>
  )
}

function setup(
  estimate: SonaApi['ai']['estimate'],
  locale: 'es' | 'en-GB' = 'es',
  promptChars?: number
): ReturnType<typeof renderWithProviders> & { user: ReturnType<typeof userEvent.setup> } {
  vi.stubGlobal('sona', createSonaMock({ ai: { estimate } }))
  const user = userEvent.setup()
  return { ...renderWithProviders(<FakeAction promptChars={promptChars} />, { locale }), user }
}

async function decision(): Promise<unknown> {
  const output = screen.getByRole('status')
  await waitFor(() => expect(output).not.toBeEmptyDOMElement())
  return JSON.parse(output.textContent) as unknown
}

describe('useExpensiveActionConfirm (H-073 CA3)', () => {
  it('acción cara con avisos: pregunta con el coste en euros; el foco empieza en Cancelar', async () => {
    const estimate = vi.fn(() => Promise.resolve(ok(EXPENSIVE)))
    const { user } = setup(estimate, 'es', 1200)
    const trigger = screen.getByRole('button', { name: 'Generar contexto' })
    await user.click(trigger)

    expect(estimate).toHaveBeenCalledWith({ feature: 'song.context', promptChars: 1200 })
    const dialog = await screen.findByRole('alertdialog', { name: '¿Generar el contexto con IA?' })
    expect(dialog).toHaveAccessibleDescription(
      /^Costará unos 0,14\s€ \(como mucho 0,37\s€\), aprox\. Se paga con el saldo de tu cuenta de Anthropic\. Puedes desactivar estos avisos en Ajustes › IA\.$/
    )
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    )
    await expectNoAxeViolations(document.body)

    await user.click(within(dialog).getByRole('button', { name: 'Generar' }))
    expect(await decision()).toEqual({ status: 'proceed', confirmedExpensive: true })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('Escape cancela, no lanza la acción y el foco vuelve al botón', async () => {
    const { user } = setup(() => Promise.resolve(ok(EXPENSIVE)))
    const trigger = screen.getByRole('button', { name: 'Generar contexto' })
    trigger.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('alertdialog')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus())
    await user.keyboard('{Escape}')
    expect(await decision()).toEqual({ status: 'cancelled' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })

  it('Cancelar no lanza la acción', async () => {
    const { user } = setup(() => Promise.resolve(ok(EXPENSIVE)))
    await user.click(screen.getByRole('button', { name: 'Generar contexto' }))
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(await decision()).toEqual({ status: 'cancelled' })
  })

  it.each([
    ['no es cara', { ...EXPENSIVE, expensive: false }],
    ['los avisos están desactivados', { ...EXPENSIVE, warnExpensive: false }]
  ])('si %s, no pregunta y sigue sin confirmar', async (_case, value) => {
    const { user } = setup(() => Promise.resolve(ok(value)))
    await user.click(screen.getByRole('button', { name: 'Generar contexto' }))
    expect(await decision()).toEqual({ status: 'proceed', confirmedExpensive: false })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('si no se puede estimar, devuelve el error y no pregunta', async () => {
    const { user } = setup(() => Promise.resolve(err('INTERNAL')))
    await user.click(screen.getByRole('button', { name: 'Generar contexto' }))
    expect(await decision()).toMatchObject({ status: 'error', error: { code: 'INTERNAL' } })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('si el puente rechaza la promesa, devuelve error null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = setup(() => Promise.reject(new Error('puente')))
    await user.click(screen.getByRole('button', { name: 'Generar contexto' }))
    expect(await decision()).toEqual({ status: 'error', error: null })
  })

  it('con CONFIRMATION_REQUIRED de la pasarela, pregunta con sus importes', async () => {
    const estimate = vi.fn()
    const { user } = setup(estimate)
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveAccessibleDescription(/0,19\s€ \(como mucho 0,46\s€\)/)
    expect(estimate).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Generar' }))
    expect(await decision()).toEqual({ status: 'proceed', confirmedExpensive: true })
  })

  it('si la pantalla se desmonta con el diálogo abierto, la acción queda cancelada', async () => {
    vi.stubGlobal(
      'sona',
      createSonaMock({ ai: { estimate: () => Promise.resolve(ok(EXPENSIVE)) } })
    )
    let result: ExpensiveActionDecision | null = null
    function Probe(): React.JSX.Element {
      const expensive = useExpensiveActionConfirm('song.fill', { title: '¿Rellenar?' })
      return (
        <>
          <Button
            onClick={() => {
              void expensive.confirm().then((value) => {
                result = value
              })
            }}
          >
            Rellenar
          </Button>
          {expensive.dialog}
        </>
      )
    }
    const user = userEvent.setup()
    const { unmount } = renderWithProviders(<Probe />)
    await user.click(screen.getByRole('button', { name: 'Rellenar' }))
    // Sin confirmLabel, el botón dice "Continuar".
    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeInTheDocument()
    unmount()
    await waitFor(() => expect(result).toEqual({ status: 'cancelled' }))
  })

  it('en en-GB', async () => {
    const { user } = setup(() => Promise.resolve(ok(EXPENSIVE)), 'en-GB')
    await user.click(screen.getByRole('button', { name: 'Generar contexto' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveAccessibleDescription(
      'It will cost about €0.14 (at most €0.37), approx. It is paid from the credit in your Anthropic account. You can turn these warnings off in Settings › AI.'
    )
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })
})
