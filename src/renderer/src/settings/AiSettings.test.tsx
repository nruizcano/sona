import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AiKeyStatus } from '@shared/ai/apiKey'
import type { SonaApi } from '@shared/ipc/api'
import { ANTHROPIC_CONSOLE_URLS } from '../ai/anthropicConsole'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { SPEND, SPEND_SETTINGS } from '../test/aiSpend'

const NONE: AiKeyStatus = { configured: false, source: null }
const STORED: AiKeyStatus = { configured: true, source: 'stored' }
const ENVIRONMENT: AiKeyStatus = { configured: true, source: 'environment' }

const KEY = 'sk-ant-test-0123456789'

type AiMock = Partial<SonaApi['ai']>

/** El control del gasto (SONA-31) se monta debajo: se le da un estado neutro. */
const SPEND_MOCKS: AiMock = {
  getSpend: () => Promise.resolve(ok(SPEND)),
  getSettings: () => Promise.resolve(ok(SPEND_SETTINGS)),
  onSpendChanged: () => () => {}
}

/** Monta Ajustes › IA con el estado inicial y las sustituciones de `ai` indicadas. */
async function renderAi(
  initial: AiKeyStatus,
  ai: AiMock = {},
  locale: 'es' | 'en-GB' = 'es'
): Promise<ReturnType<typeof renderWithRouter>> {
  vi.stubGlobal(
    'sona',
    createSonaMock({
      ai: { ...SPEND_MOCKS, getKeyStatus: () => Promise.resolve(ok(initial)), ...ai }
    })
  )
  const result = renderWithRouter('/settings/ai', { locale })
  await screen.findByRole('heading', { level: 1, name: locale === 'es' ? 'IA' : 'AI' })
  return result
}

/**
 * Aviso de estado de la sección de la clave. La barra lateral tiene otro (el
 * del piano) y el control del gasto tiene la región, vacía, de "IA en pausa".
 */
async function findStatus(): Promise<HTMLElement> {
  return waitFor(() => {
    const statuses = within(screen.getByRole('main'))
      .getAllByRole('status')
      .filter((element) => element.textContent.trim() !== '')
    expect(statuses).toHaveLength(1)
    return statuses[0]!
  })
}

function keyField(name: RegExp | string = /^(Nueva clave|Clave) de la API$/): HTMLElement {
  return screen.getByLabelText(name)
}

describe('Ajustes › IA: sin clave', () => {
  it('muestra "Sin configurar" y un campo de contraseña sin autocompletado; pasa axe', async () => {
    await renderAi(NONE)
    expect(await screen.findByText('Sin configurar')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Clave de la API de Claude' }))
    const field = keyField('Clave de la API')
    expect(field).toHaveAttribute('type', 'password')
    expect(field).toHaveAttribute('autocomplete', 'off')
    expect(field).toHaveAttribute('spellcheck', 'false')
    expect(field).toHaveAccessibleDescription('Pégala aquí. Sona la prueba antes de guardarla.')
    expect(screen.queryByRole('button', { name: 'Probar la clave' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar la clave' })).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Crea una clave en la consola de Anthropic/ })
    ).toHaveAttribute('href', ANTHROPIC_CONSOLE_URLS.apiKeys)
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('con el campo vacío marca el error en el campo y no llama a main', async () => {
    const testKey = vi.fn()
    const { user } = await renderAi(NONE, { testKey })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), '   ')
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))
    const field = keyField('Clave de la API')
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(
      'Pégala aquí. Sona la prueba antes de guardarla. Escribe o pega tu clave de la API.'
    )
    expect(testKey).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })

    // Al escribir, el error desaparece.
    await user.type(field, 'x')
    expect(field).not.toHaveAttribute('aria-invalid')
  })

  it('prueba la clave sin guardarla, la guarda si funciona y dice "Funciona." (CA1, CA2)', async () => {
    const testKey = vi.fn(() => Promise.resolve(ok(null)))
    const setKey = vi.fn(() => Promise.resolve(ok(STORED)))
    const { user } = await renderAi(NONE, { testKey, setKey })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), KEY)
    await user.keyboard('{Enter}')

    const status = await findStatus()
    expect(status).toHaveTextContent('Funciona. La clave se ha guardado.')
    expect(testKey).toHaveBeenCalledWith({ apiKey: KEY })
    expect(setKey).toHaveBeenCalledWith({ apiKey: KEY })
    expect(testKey.mock.invocationCallOrder[0]).toBeLessThan(setKey.mock.invocationCallOrder[0]!)

    // CA2: el campo se vacía y la clave no aparece en ningún sitio; solo el estado.
    const field = keyField('Nueva clave de la API')
    expect(field).toHaveValue('')
    expect(document.body.innerHTML).not.toContain(KEY)
    expect(screen.getByText('Configurada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Probar la clave' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Borrar la clave' })).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('una clave no válida no se guarda: el error va en el campo, con el foco', async () => {
    const setKey = vi.fn()
    const { user } = await renderAi(NONE, {
      testKey: () => Promise.resolve(err('INVALID_API_KEY')),
      setKey
    })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), KEY)
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))

    const field = keyField('Clave de la API')
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
    expect(field).toHaveFocus()
    expect(field).toHaveAccessibleDescription(
      /La clave de la API no es válida o ha caducado\. Comprueba que la has copiado entera/
    )
    // Se conserva lo escrito para corregirlo.
    expect(field).toHaveValue(KEY)
    expect(setKey).not.toHaveBeenCalled()
    expect(screen.getByText('Sin configurar')).toBeInTheDocument()
  })

  it('sin saldo no se guarda y ofrece abrir la consola de Anthropic', async () => {
    const setKey = vi.fn()
    const { user } = await renderAi(NONE, {
      testKey: () => Promise.resolve(err('CREDIT_EXHAUSTED')),
      setKey
    })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), KEY)
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Tu cuenta de Anthropic se ha quedado sin saldo.')
    expect(within(alert).getByRole('link', { name: /Abrir consola/ })).toHaveAttribute(
      'href',
      ANTHROPIC_CONSOLE_URLS.billing
    )
    expect(
      within(alert).queryByRole('button', { name: 'Guardar sin probar' })
    ).not.toBeInTheDocument()
    expect(setKey).not.toHaveBeenCalled()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it.each(['NETWORK_ERROR', 'SERVICE_UNAVAILABLE', 'RATE_LIMITED'] as const)(
    '%s: ofrece reintentar y guardar sin probar',
    async (code) => {
      const testKey = vi
        .fn<SonaApi['ai']['testKey']>()
        .mockResolvedValueOnce(err(code))
        .mockResolvedValueOnce(err(code))
      const setKey = vi.fn(() => Promise.resolve(ok(STORED)))
      const { user } = await renderAi(NONE, { testKey, setKey })
      await screen.findByText('Sin configurar')
      await user.type(keyField('Clave de la API'), KEY)
      await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))

      let alert = await screen.findByRole('alert')
      // Reintentar vuelve a probar la misma clave; el foco no se pierde.
      await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
      await waitFor(() => expect(testKey).toHaveBeenCalledTimes(2))
      expect(testKey).toHaveBeenLastCalledWith({ apiKey: KEY })
      expect(screen.getByRole('button', { name: 'Probar y guardar' })).toHaveFocus()
      expect(setKey).not.toHaveBeenCalled()

      alert = await screen.findByRole('alert')
      await user.click(within(alert).getByRole('button', { name: 'Guardar sin probar' }))
      expect(await findStatus()).toHaveTextContent(
        'Se ha guardado la clave sin probarla. Pruébala cuando vuelva la conexión.'
      )
      expect(setKey).toHaveBeenCalledWith({ apiKey: KEY })
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Probar y guardar' })).toHaveFocus()
      expect(keyField('Nueva clave de la API')).toHaveValue('')
    }
  )

  it('si el cifrado de Windows no está disponible, lo explica y no cambia el estado', async () => {
    const { user } = await renderAi(NONE, {
      testKey: () => Promise.resolve(ok(null)),
      setKey: () => Promise.resolve(err('ENCRYPTION_UNAVAILABLE'))
    })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), KEY)
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El cifrado de Windows no está disponible'
    )
    expect(screen.getByText('Sin configurar')).toBeInTheDocument()
  })

  it('si el puente rechaza la promesa, muestra el mensaje genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = await renderAi(NONE, { testKey: () => Promise.reject(new Error('puente')) })
    await screen.findByText('Sin configurar')
    await user.type(keyField('Clave de la API'), KEY)
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
  })
})

describe('Ajustes › IA: con clave', () => {
  it('muestra "Configurada" sin la clave y prueba la vigente', async () => {
    const testKey = vi.fn(() => Promise.resolve(ok(null)))
    const { user } = await renderAi(STORED, { testKey })
    expect(await screen.findByText('Configurada')).toBeInTheDocument()
    expect(keyField('Nueva clave de la API')).toHaveAccessibleDescription(
      'Sustituye a la clave actual. Sona la prueba antes de guardarla.'
    )
    await user.click(screen.getByRole('button', { name: 'Probar la clave' }))
    expect(await findStatus()).toHaveTextContent('Funciona. La clave es válida.')
    expect(testKey).toHaveBeenCalledWith({})
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si la clave vigente ya no vale, lo dice', async () => {
    const { user } = await renderAi(STORED, {
      testKey: () => Promise.resolve(err('INVALID_API_KEY'))
    })
    await screen.findByText('Configurada')
    await user.click(screen.getByRole('button', { name: 'Probar la clave' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('La clave de la API no es válida o ha caducado.')
    // Ya se está en Ajustes: no se ofrece "Ir a Ajustes".
    expect(within(alert).queryByRole('link')).not.toBeInTheDocument()
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
  })

  it('sustituye la clave por otra', async () => {
    const testKey = vi.fn(() => Promise.resolve(ok(null)))
    const setKey = vi.fn(() => Promise.resolve(ok(STORED)))
    const { user } = await renderAi(STORED, { testKey, setKey })
    await screen.findByText('Configurada')
    await user.type(keyField('Nueva clave de la API'), KEY)
    await user.click(screen.getByRole('button', { name: 'Probar y guardar' }))
    expect(await findStatus()).toHaveTextContent('Funciona.')
    expect(testKey).toHaveBeenCalledWith({ apiKey: KEY })
    expect(setKey).toHaveBeenCalledWith({ apiKey: KEY })
  })

  it('borrar pide confirmación: Escape cancela y el foco vuelve al botón', async () => {
    const deleteKey = vi.fn()
    const { user } = await renderAi(STORED, { deleteKey })
    await screen.findByText('Configurada')
    const trigger = screen.getByRole('button', { name: 'Borrar la clave' })
    await user.click(trigger)
    const dialog = await screen.findByRole('alertdialog', { name: '¿Borrar la clave de la API?' })
    expect(dialog).toHaveAccessibleDescription(
      'Las funciones de IA se desactivarán hasta que añadas otra clave.'
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus())
    await expectNoAxeViolations(document.body)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(deleteKey).not.toHaveBeenCalled()
  })

  it('al borrarla, el estado pasa a "Sin configurar" y el foco va al campo', async () => {
    const deleteKey = vi.fn(() => Promise.resolve(ok(NONE)))
    const { user } = await renderAi(STORED, { deleteKey })
    await screen.findByText('Configurada')
    await user.click(screen.getByRole('button', { name: 'Borrar la clave' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Borrar' }))

    expect(await findStatus()).toHaveTextContent('Se ha borrado la clave.')
    expect(deleteKey).toHaveBeenCalledWith()
    expect(screen.getByText('Sin configurar')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar la clave' })).not.toBeInTheDocument()
    await waitFor(() => expect(keyField('Clave de la API')).toHaveFocus())
  })

  it('en desarrollo, la clave del entorno no se puede borrar desde aquí', async () => {
    await renderAi(ENVIRONMENT)
    expect(await screen.findByText('Desde la variable de entorno (desarrollo)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Probar la clave' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar la clave' })).not.toBeInTheDocument()
  })

  it('al borrar la guardada en desarrollo, avisa de que sigue la del entorno', async () => {
    const { user } = await renderAi(STORED, {
      deleteKey: () => Promise.resolve(ok(ENVIRONMENT))
    })
    await screen.findByText('Configurada')
    await user.click(screen.getByRole('button', { name: 'Borrar la clave' }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Borrar' })
    )
    expect(await findStatus()).toHaveTextContent(
      'Se ha borrado la clave guardada. Sona sigue usando la de la variable de entorno (desarrollo).'
    )
    expect(screen.getByText('Desde la variable de entorno (desarrollo)')).toBeInTheDocument()
  })
})

describe('Ajustes › IA: estado', () => {
  it('si no se puede leer el estado, lo dice y permite reintentar', async () => {
    const getKeyStatus = vi
      .fn<SonaApi['ai']['getKeyStatus']>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockResolvedValueOnce(ok(STORED))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('sona', createSonaMock({ ai: { ...SPEND_MOCKS, getKeyStatus } }))
    const { user } = renderWithRouter('/settings/ai')
    expect(
      await screen.findByText('No se ha podido comprobar si hay una clave guardada.')
    ).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Algo ha fallado. Vuelve a intentarlo.')
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Configurada')).toBeInTheDocument()
  })
})

describe('Ajustes › IA en en-GB', () => {
  it('traduce la sección y el resultado', async () => {
    const { user } = await renderAi(
      NONE,
      {
        testKey: () => Promise.resolve(ok(null)),
        setKey: () => Promise.resolve(ok(STORED))
      },
      'en-GB'
    )
    expect(await screen.findByText('Not set up')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Claude API key' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('API key'), KEY)
    await user.click(screen.getByRole('button', { name: 'Test and save' }))
    expect(await findStatus()).toHaveTextContent('It works. The key has been saved.')
    expect(screen.getByText('Set up')).toBeInTheDocument()
    expect(screen.getByLabelText('New API key')).toHaveValue('')
    await expectNoAxeViolations(document.body, { region: true })
  })
})
