import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AiKeyStatus } from '@shared/ai/apiKey'
import type { AiSpend, AiSpendSettings, AiSpendSettingsPatch } from '@shared/ai/spend'
import type { SonaApi } from '@shared/ipc/api'
import { ANTHROPIC_CONSOLE_URLS } from '../ai/anthropicConsole'
import { SPEND, SPEND_SETTINGS } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'

const STORED: AiKeyStatus = { configured: true, source: 'stored' }

// Intl separa la cantidad y la moneda con un espacio de no separación.
const nbsp = ' '

type AiMock = Partial<SonaApi['ai']>

interface Rendered extends ReturnType<typeof renderWithRouter> {
  /** Emite `ai:spendChanged` como lo haría main. */
  emitSpend: (spend: AiSpend) => void
}

/** Monta Ajustes › IA con el gasto y los ajustes indicados. */
async function renderSpend(
  {
    spend = SPEND,
    settings = SPEND_SETTINGS,
    ai = {}
  }: { spend?: AiSpend; settings?: AiSpendSettings; ai?: AiMock } = {},
  locale: 'es' | 'en-GB' = 'es'
): Promise<Rendered> {
  let listener: ((spend: AiSpend) => void) | null = null
  vi.stubGlobal(
    'sona',
    createSonaMock({
      ai: {
        getKeyStatus: () => Promise.resolve(ok(STORED)),
        getSpend: () => Promise.resolve(ok(spend)),
        getSettings: () => Promise.resolve(ok(settings)),
        onSpendChanged: (callback) => {
          listener = callback
          return () => {
            listener = null
          }
        },
        ...ai
      }
    })
  )
  const result = renderWithRouter('/settings/ai', { locale })
  await screen.findByRole('heading', {
    level: 2,
    name: locale === 'es' ? 'Control del gasto' : 'Spending control'
  })
  return {
    ...result,
    emitSpend: (next) => {
      act(() => listener?.(next))
    }
  }
}

/** Valor de un `<dd>` por el texto de su `<dt>`. */
function definition(term: string): HTMLElement {
  const dt = screen.getByText(term, { selector: 'dt' })
  const dd = dt.nextElementSibling
  if (!(dd instanceof HTMLElement)) throw new Error(`sin valor para ${term}`)
  return dd
}

/** `setSettings` que guarda el parche sobre los ajustes indicados. */
function setSettingsMock(
  base: AiSpendSettings = SPEND_SETTINGS
): ReturnType<typeof vi.fn<SonaApi['ai']['setSettings']>> {
  return vi.fn<SonaApi['ai']['setSettings']>((patch: AiSpendSettingsPatch) =>
    Promise.resolve(ok({ ...base, ...patch }))
  )
}

describe('Ajustes › IA: control del gasto (H-073)', () => {
  it('CA1 y CA5: gasto del mes en euros, tipo de cambio con fuente y fecha, y recordatorio de la cuenta', async () => {
    await renderSpend()
    expect(await screen.findByText(`1,50${nbsp}€ (aprox.)`)).toBeInTheDocument()
    expect(definition('Gasto estimado este mes')).toHaveTextContent(`1,50${nbsp}€ (aprox.)`)
    expect(definition('Límite mensual')).toHaveTextContent('Sin límite')
    expect(definition('Tipo de cambio')).toHaveTextContent(
      `1${nbsp}€ = 1,0801${nbsp}USD (BCE, 04/12/2026)`
    )
    // Sin saldo cargado, no se muestra el saldo estimado.
    expect(screen.queryByText('Saldo estimado')).not.toBeInTheDocument()

    expect(
      screen.getByText(/Tu cuenta de Anthropic es individual y de recarga manual/)
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Ver el gasto real y recargar en la consola de Anthropic/ })
    ).toHaveAttribute('href', ANTHROPIC_CONSOLE_URLS.billing)
    await screen.findByLabelText('Límite mensual (€)')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('se actualiza solo con ai:spendChanged', async () => {
    const { emitSpend } = await renderSpend()
    await screen.findByText(`1,50${nbsp}€ (aprox.)`)
    emitSpend({ ...SPEND, monthUsd: 2.7, monthEur: 2.5 })
    expect(definition('Gasto estimado este mes')).toHaveTextContent(`2,50${nbsp}€ (aprox.)`)
  })

  it('muestra el tipo manual y el aproximado por defecto', async () => {
    const { emitSpend } = await renderSpend({
      spend: {
        ...SPEND,
        fx: { usdPerEur: 1.1, source: 'manual', date: '2026-12-05T10:00:00.000Z' }
      }
    })
    await waitFor(() =>
      expect(definition('Tipo de cambio')).toHaveTextContent(
        `1${nbsp}€ = 1,10${nbsp}USD (manual, 05/12/2026)`
      )
    )
    emitSpend({ ...SPEND, fx: { usdPerEur: 1.08, source: 'default', date: null } })
    expect(definition('Tipo de cambio')).toHaveTextContent(
      'aproximado; no se ha podido consultar el BCE'
    )
  })

  it('CA2: el límite está vacío por defecto y se guarda en euros', async () => {
    const setSettings = setSettingsMock()
    const { user } = await renderSpend({ ai: { setSettings } })
    const field = await screen.findByLabelText('Límite mensual (€)')
    expect(field).toHaveValue('')
    expect(field).toHaveAccessibleDescription(/Déjalo vacío para no tener límite/)

    await user.type(field, '7,50')
    await user.click(screen.getByRole('button', { name: 'Guardar el límite' }))
    expect(setSettings).toHaveBeenCalledWith({ monthlyLimitEur: 7.5 })
    expect(await screen.findByText(`Límite guardado: 7,50${nbsp}€ al mes.`)).toBeInTheDocument()
    expect(field).toHaveValue('7,5')
  })

  it('CA2: vaciar el campo quita el límite', async () => {
    const settings = { ...SPEND_SETTINGS, monthlyLimitEur: 5 }
    const setSettings = setSettingsMock(settings)
    const { user } = await renderSpend({ settings, ai: { setSettings } })
    const field = await screen.findByLabelText('Límite mensual (€)')
    expect(field).toHaveValue('5')
    await user.clear(field)
    await user.keyboard('{Enter}')
    expect(setSettings).toHaveBeenCalledWith({ monthlyLimitEur: null })
    expect(
      await screen.findByText('Límite quitado. La IA no tiene límite mensual.')
    ).toBeInTheDocument()
  })

  it.each([
    ['abc', /Escribe una cantidad en euros, por ejemplo 5 o 7,50/],
    ['0', /El límite tiene que ser mayor que 0/],
    ['1000000', /demasiado grande/]
  ])('CA2: "%s" no es un límite válido: error en el campo y foco', async (text, error) => {
    const setSettings = vi.fn()
    const { user } = await renderSpend({ ai: { setSettings } })
    const field = await screen.findByLabelText('Límite mensual (€)')
    await user.type(field, text)
    await user.click(screen.getByRole('button', { name: 'Guardar el límite' }))
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(error)
    expect(field).toHaveFocus()
    expect(setSettings).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })

    await user.type(field, '1')
    expect(field).not.toHaveAttribute('aria-invalid')
  })

  it('si no se puede guardar, lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = await renderSpend({
      ai: { setSettings: () => Promise.reject(new Error('puente')) }
    })
    await user.type(await screen.findByLabelText('Límite mensual (€)'), '5')
    await user.click(screen.getByRole('button', { name: 'Guardar el límite' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
  })

  it('CA3: el interruptor de avisos está activado por defecto y se puede desactivar', async () => {
    const setSettings = setSettingsMock()
    const { user } = await renderSpend({ ai: { setSettings } })
    const toggle = await screen.findByRole('switch', { name: 'Avisar antes de las acciones caras' })
    expect(toggle).toBeChecked()
    expect(toggle).toHaveAccessibleDescription(
      /^Antes de una acción que cueste 0,05\sUSD \(unos 0,05\s€\) o más, o que busque en internet, Sona te dice el coste aproximado en euros y te pregunta si quieres seguir\.$/
    )
    toggle.focus()
    await user.keyboard(' ')
    expect(setSettings).toHaveBeenCalledWith({ warnExpensive: false })
    await waitFor(() => expect(toggle).not.toBeChecked())
  })

  it('CA3: mientras no se conoce el gasto, el umbral se muestra solo en USD', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await renderSpend({ ai: { getSpend: () => Promise.resolve(err('INTERNAL')) } })
    const toggle = await screen.findByRole('switch', { name: 'Avisar antes de las acciones caras' })
    await screen.findByText('No se ha podido leer el gasto de IA.')
    expect(toggle).toHaveAccessibleDescription(/^Antes de una acción que cueste 0,05\sUSD o más,/)
  })

  it('CA3: si no se puede cambiar el aviso, el interruptor no cambia y lo dice', async () => {
    const { user } = await renderSpend({
      ai: { setSettings: () => Promise.resolve(err('INTERNAL')) }
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const toggle = await screen.findByRole('switch', { name: 'Avisar antes de las acciones caras' })
    await user.click(toggle)
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo ha fallado.')
    expect(toggle).toBeChecked()
  })

  it('CA4: con el límite alcanzado, avisa de que la IA está en pausa (sin enlace a Ajustes)', async () => {
    const { emitSpend } = await renderSpend()
    await screen.findByText(`1,50${nbsp}€ (aprox.)`)
    const main = screen.getByRole('main')
    // La región viva ya está montada (vacía) antes de la pausa: así se anuncia.
    const regions = within(main).getAllByRole('status')
    expect(regions.some((region) => region.textContent === '')).toBe(true)

    emitSpend({
      ...SPEND,
      monthEur: 5.2,
      monthUsd: 5.62,
      limitEur: 5,
      limitUsd: 5.4,
      limitReached: true
    })
    const notice = within(main)
      .getAllByRole('status')
      .find((region) => region.textContent.includes('IA en pausa'))
    expect(notice).toHaveTextContent(
      `IA en pausa. Has llegado a tu límite mensual de gasto en IA (5,00${nbsp}€).`
    )
    expect(notice).toHaveTextContent('El resto de Sona sigue funcionando.')
    expect(within(notice!).queryByRole('link')).not.toBeInTheDocument()
    expect(definition('Límite mensual')).toHaveTextContent(`5,00${nbsp}€`)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('D9: saldo cargado opcional, saldo estimado y aviso de saldo bajo', async () => {
    const setSettings = setSettingsMock()
    const { user, emitSpend } = await renderSpend({ ai: { setSettings } })
    const field = await screen.findByLabelText('Saldo que has cargado (USD)')
    expect(field).toHaveValue('')
    await user.type(field, '10')
    await user.click(screen.getByRole('button', { name: 'Guardar el saldo' }))
    expect(setSettings).toHaveBeenCalledWith({ creditLoadedUsd: 10 })
    expect(await screen.findByText(`Saldo cargado guardado: 10,00${nbsp}USD.`)).toBeInTheDocument()

    emitSpend({ ...SPEND, estimatedBalanceUsd: 8.38, estimatedBalanceEur: 7.76 })
    expect(definition('Saldo estimado')).toHaveTextContent(`7,76${nbsp}€ (aprox.)`)
    expect(screen.queryByText(/Te queda poco saldo/)).not.toBeInTheDocument()

    emitSpend({ ...SPEND, estimatedBalanceUsd: -0.2, estimatedBalanceEur: -0.19 })
    expect(definition('Saldo estimado')).toHaveTextContent(`-0,19${nbsp}€ (aprox.)`)
    expect(screen.getByText(/Te queda poco saldo según la estimación/)).toBeInTheDocument()
  })

  it('D9: con un saldo ya indicado, dice desde cuándo', async () => {
    await renderSpend({
      settings: {
        ...SPEND_SETTINGS,
        creditLoadedUsd: 20,
        creditLoadedAt: '2026-12-02T12:00:00.000Z'
      }
    })
    const field = await screen.findByLabelText('Saldo que has cargado (USD)')
    expect(field).toHaveValue('20')
    expect(field).toHaveAccessibleDescription(/Indicado el 2 dic 2026/)
  })

  it('D8: tipo de cambio manual entre 0,5 y 3; vacío vuelve al del BCE', async () => {
    const settings = { ...SPEND_SETTINGS, manualUsdPerEur: 1.1 }
    const setSettings = setSettingsMock(settings)
    const { user } = await renderSpend({ settings, ai: { setSettings } })
    const field = await screen.findByLabelText('Tipo de cambio manual (USD por 1 €)')
    expect(field).toHaveValue('1,1')

    await user.clear(field)
    await user.type(field, '5')
    await user.click(screen.getByRole('button', { name: 'Guardar el tipo de cambio' }))
    expect(field).toHaveAccessibleDescription(/Tiene que estar entre 0,5 y 3/)
    expect(setSettings).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, '1.0750')
    await user.click(screen.getByRole('button', { name: 'Guardar el tipo de cambio' }))
    expect(setSettings).toHaveBeenLastCalledWith({ manualUsdPerEur: 1.075 })
    expect(
      await screen.findByText(`Tipo de cambio guardado: 1${nbsp}€ = 1,075${nbsp}USD.`)
    ).toBeInTheDocument()

    await user.clear(field)
    await user.click(screen.getByRole('button', { name: 'Guardar el tipo de cambio' }))
    expect(setSettings).toHaveBeenLastCalledWith({ manualUsdPerEur: null })
    expect(await screen.findByText('Se usará el tipo de cambio del BCE.')).toBeInTheDocument()
  })

  it('si no se puede leer el gasto, lo dice y permite reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getSpend = vi
      .fn<SonaApi['ai']['getSpend']>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockResolvedValueOnce(ok(SPEND))
    const { user } = await renderSpend({ ai: { getSpend } })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se ha podido leer el gasto de IA.')
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText(`1,50${nbsp}€ (aprox.)`)).toBeInTheDocument()
  })

  it('si no se pueden leer los ajustes, lo dice y permite reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getSettings = vi
      .fn<SonaApi['ai']['getSettings']>()
      .mockRejectedValueOnce(new Error('puente'))
      .mockResolvedValueOnce(ok(SPEND_SETTINGS))
    const { user } = await renderSpend({ ai: { getSettings } })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se han podido leer los ajustes del gasto de IA.')
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByLabelText('Límite mensual (€)')).toBeInTheDocument()
  })

  it('en en-GB', async () => {
    const setSettings = setSettingsMock()
    const { user } = await renderSpend({ ai: { setSettings } }, 'en-GB')
    expect(await screen.findByText('€1.50 (approx.)')).toBeInTheDocument()
    expect(definition('Exchange rate')).toHaveTextContent(`€1 = USD${nbsp}1.0801 (ECB, 04/12/2026)`)
    expect(screen.getByText(/individual and topped up manually/)).toBeInTheDocument()
    const field = await screen.findByLabelText('Monthly limit (€)')
    await user.type(field, '7.5')
    await user.click(screen.getByRole('button', { name: 'Save the limit' }))
    expect(await screen.findByText('Limit saved: €7.50 a month.')).toBeInTheDocument()
    expect(
      screen.getByRole('switch', { name: 'Warn me before costly actions' })
    ).toHaveAccessibleDescription(/USD\s0\.05 \(about €0\.05\) or more/)
    await expectNoAxeViolations(document.body, { region: true })
  })
})
