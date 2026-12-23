import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE } from '@shared/ui/appearance'
import { APPEARANCE_ATTRIBUTES } from '../theme/appearance'
import { createAppearanceStore } from '../theme/appearanceStore'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { createSonaMock } from '../test/sonaMock'
import { UiCatalog } from './UiCatalog'

/** En la app, la página va dentro del <main> del armazón (AppShell). */
function renderInMain() {
  return renderWithProviders(
    <main>
      <UiCatalog />
    </main>
  )
}

afterEach(() => {
  for (const name of APPEARANCE_ATTRIBUTES) document.documentElement.removeAttribute(name)
})

describe('UiCatalog (página de muestra, ADR 0014 D7)', () => {
  it('muestra los componentes en claro y en oscuro sin infracciones de axe', async () => {
    vi.stubGlobal('sona', createSonaMock())
    const { container } = renderInMain()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Página de muestra de la interfaz' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tema claro' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tema oscuro' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Guardar' })).toHaveLength(2)
    // La tabla de contrastes se calcula con el tokens.css real.
    expect(screen.getByRole('table')).toBeInTheDocument()
    await expectNoAxeViolations(container, { region: true })
    // axe recorre toda la página de muestra: con el equipo cargado pasa de 5 s.
  }, 20_000)

  it('los controles cambian los data-* de <html> sin guardar y, al salir, vuelven los guardados', async () => {
    const user = userEvent.setup()
    // Sin mocks: cualquier llamada a window.sona (p. ej. setSettings) rechazaría.
    const sona = createSonaMock()
    const setSettings = vi.spyOn(sona.appearance, 'setSettings')
    vi.stubGlobal('sona', sona)
    const root = document.documentElement
    const appearance = createAppearanceStore(root, { ...DEFAULT_APPEARANCE, textSize: '125' }, null)

    const { unmount } = renderWithProviders(
      <main>
        <UiCatalog />
      </main>,
      { appearance }
    )
    // Parte de los ajustes guardados.
    expect(screen.getByRole('combobox', { name: 'Tamaño del texto' })).toHaveValue('125')
    expect(screen.getByRole('combobox', { name: 'Contraste' })).toHaveValue('system')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tamaño del texto' }), '150')
    expect(root.dataset['textSize']).toBe('150')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Contraste' }), 'high')
    expect(root.dataset['contrast']).toBe('high')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Espaciado del texto' }), 'wide')
    expect(root.dataset['textSpacing']).toBe('wide')
    expect(setSettings).not.toHaveBeenCalled()
    expect(appearance.getSnapshot().textSize).toBe('125')

    // Un cambio guardado mientras la página está abierta (evento de main) no la pisa…
    act(() => appearance.set({ ...DEFAULT_APPEARANCE, textSize: '175' }))
    expect(root.dataset['textSize']).toBe('150')

    // …y es lo que queda al salir.
    unmount()
    expect(root.dataset['textSize']).toBe('175')
    expect(root.dataset['contrast']).toBe('standard')
    expect(root.dataset['textSpacing']).toBe('normal')
  })

  it('cambia el idioma solo dentro de la página', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('sona', createSonaMock())
    const { i18n } = renderInMain()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma de la página' }), 'en-GB')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Interface sample page' })
    ).toBeInTheDocument()
    // El contenido de la página (dentro del <main> del armazón) lleva su idioma.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Interface sample page' }).closest('[lang]')
    ).toHaveAttribute('lang', 'en-GB')
    expect(i18n.language).toBe('es')
  })
})
