import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '@shared/i18n/locales'
import { DEFAULT_APPEARANCE, type Appearance, type AppearancePatch } from '@shared/ui/appearance'
import { APPEARANCE_ATTRIBUTES } from '../theme/appearance'
import { createAppearanceStore, type AppearanceStore } from '../theme/appearanceStore'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { AppearanceSettings } from './AppearanceSettings'

const root = document.documentElement

/** Espacio duro (U+00A0): Intl lo pone entre el número y el %. */
const NBSP = String.fromCharCode(0xa0)

afterEach(() => {
  for (const name of APPEARANCE_ATTRIBUTES) root.removeAttribute(name)
})

/** `setSettings` simulado que guarda el cambio como haría `main`. */
function fakeSetSettings(initial: Appearance) {
  let current = { ...initial }
  return vi.fn((patch: AppearancePatch) => {
    current = { ...current, ...patch }
    return Promise.resolve(ok({ ...current }))
  })
}

function renderSettings({
  initial = DEFAULT_APPEARANCE,
  locale = 'es',
  setSettings = fakeSetSettings(initial)
}: {
  initial?: Appearance
  locale?: Locale
  setSettings?: SonaSetSettings
} = {}): { store: AppearanceStore; setSettings: SonaSetSettings } {
  vi.stubGlobal('sona', createSonaMock({ appearance: { setSettings } }))
  // Almacén sobre el <html> real, sin preferencias del sistema (jsdom).
  const store = createAppearanceStore(root, initial, null)
  renderWithProviders(
    <main>
      <AppearanceSettings />
    </main>,
    { locale, appearance: store }
  )
  return { store, setSettings }
}

type SonaSetSettings = ReturnType<typeof createSonaMock>['appearance']['setSettings']

const ES_LABELS = [
  'Tema',
  'Alto contraste',
  'Tamaño del texto',
  'Grosor del texto',
  'Fuente',
  'Espaciado del texto',
  'Tamaño de los controles',
  'Animaciones'
]

describe('Ajustes › Apariencia y accesibilidad', () => {
  it('muestra los ocho ajustes con sus valores guardados y sus opciones', async () => {
    renderSettings()

    expect(screen.getAllByRole('combobox')).toHaveLength(8)
    for (const label of ES_LABELS) {
      expect(screen.getByRole('combobox', { name: label })).toBeInTheDocument()
    }
    const options = (name: string): (string | null)[] =>
      within(screen.getByRole('combobox', { name }))
        .getAllByRole('option')
        .map((option) => option.textContent)

    expect(screen.getByRole('combobox', { name: 'Tema' })).toHaveValue('system')
    expect(options('Tema')).toEqual(['Del sistema', 'Claro', 'Oscuro'])
    expect(options('Alto contraste')).toEqual(['Del sistema', 'Activado', 'Desactivado'])
    expect(options('Tamaño del texto')).toEqual(
      ['100', '125', '150', '175', '200'].map((n) => `${n}${NBSP}%`)
    )
    expect(options('Grosor del texto')).toEqual(['Normal', 'Negrita'])
    expect(options('Fuente')).toEqual(['Segoe UI', 'Atkinson Hyperlegible Next', 'Lexend'])
    expect(screen.getByRole('combobox', { name: 'Espaciado del texto' })).toHaveValue('normal')
    expect(options('Espaciado del texto')).toEqual(['Normal', 'Amplio'])
    expect(
      screen.getByRole('combobox', { name: 'Espaciado del texto' })
    ).toHaveAccessibleDescription(
      '«Amplio» deja más espacio entre líneas, letras, palabras y párrafos. La partitura no cambia.'
    )
    expect(options('Tamaño de los controles')).toEqual(['Compactos', 'Normales', 'Grandes'])
    expect(screen.getByRole('combobox', { name: 'Tamaño de los controles' })).toHaveValue('normal')
    expect(options('Animaciones')).toEqual(['Del sistema', 'Reducidas', 'Normales'])
    // Cada ajuste explica qué hace (enlazado con aria-describedby).
    expect(screen.getByRole('combobox', { name: 'Animaciones' })).toHaveAccessibleDescription(
      '«Del sistema» sigue a Efectos de animación de Windows.'
    )
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Tema y contraste',
      'Texto',
      'Controles y animaciones'
    ])
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('cada fuente se muestra con su propia letra', () => {
    renderSettings()
    const select = screen.getByRole('combobox', { name: 'Fuente' })
    expect(within(select).getByRole('option', { name: 'Lexend' })).toHaveStyle({
      fontFamily: "'Lexend'"
    })
    expect(within(select).getByRole('option', { name: 'Atkinson Hyperlegible Next' })).toHaveStyle({
      fontFamily: "'Atkinson Hyperlegible Next'"
    })
  })

  it('cada cambio se guarda y se aplica al momento a <html>', async () => {
    const user = userEvent.setup()
    const { store, setSettings } = renderSettings()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Tamaño del texto' }), '150')
    expect(setSettings).toHaveBeenLastCalledWith({ textSize: '150' })
    expect(root.dataset['textSize']).toBe('150')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Grosor del texto' }), 'Negrita')
    expect(setSettings).toHaveBeenLastCalledWith({ textWeight: 'bold' })
    expect(root.dataset['textWeight']).toBe('bold')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Fuente' }), 'Lexend')
    expect(root.dataset['font']).toBe('lexend')

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Espaciado del texto' }),
      'Amplio'
    )
    expect(setSettings).toHaveBeenLastCalledWith({ textSpacing: 'wide' })
    expect(root.dataset['textSpacing']).toBe('wide')

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Tamaño de los controles' }),
      'Grandes'
    )
    expect(root.dataset['controlSize']).toBe('large')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Alto contraste' }), 'Activado')
    expect(root.dataset['contrast']).toBe('high')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Animaciones' }), 'Reducidas')
    expect(root.dataset['motion']).toBe('reduce')

    // El tema lo aplica main (nativeTheme.themeSource): aquí solo se guarda.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tema' }), 'Oscuro')
    expect(setSettings).toHaveBeenLastCalledWith({ theme: 'dark' })
    expect(screen.getByRole('combobox', { name: 'Tema' })).toHaveValue('dark')

    // El estado global de la apariencia queda al día.
    expect(store.getSnapshot()).toEqual({
      theme: 'dark',
      contrast: 'high',
      textSize: '150',
      textWeight: 'bold',
      font: 'lexend',
      controlSize: 'large',
      motion: 'reduce',
      textSpacing: 'wide'
    })
    expect(setSettings).toHaveBeenCalledTimes(8)
    // Se anuncia sin mover el foco ni repetir el aviso en cada cambio.
    expect(screen.getByRole('status')).toHaveTextContent('Cambios guardados.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('se recorre con el teclado y el foco no se pierde al guardar', async () => {
    const user = userEvent.setup()
    renderSettings()

    for (const label of ES_LABELS) {
      await user.tab()
      expect(screen.getByRole('combobox', { name: label })).toHaveFocus()
    }

    await user.tab({ shift: true })
    await user.tab({ shift: true })
    await user.tab({ shift: true })
    const fontSelect = screen.getByRole('combobox', { name: 'Fuente' })
    expect(fontSelect).toHaveFocus()
    await user.selectOptions(fontSelect, 'Atkinson Hyperlegible Next')
    expect(root.dataset['font']).toBe('atkinson')
    // No se deshabilita mientras guarda: el foco sigue en el selector.
    expect(fontSelect).toHaveFocus()
    expect(fontSelect).toBeEnabled()
  })

  it('se actualiza con appearance:settingsChanged (cambio desde otra ventana)', () => {
    const { store } = renderSettings()

    act(() => store.set({ ...DEFAULT_APPEARANCE, textSize: '200', motion: 'reduce' }))

    expect(screen.getByRole('combobox', { name: 'Tamaño del texto' })).toHaveValue('200')
    expect(screen.getByRole('combobox', { name: 'Animaciones' })).toHaveValue('reduce')
    expect(root.dataset['textSize']).toBe('200')
    expect(root.dataset['motion']).toBe('reduce')
  })

  it('si main devuelve un error, lo dice y el ajuste sigue como estaba', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { store } = renderSettings({
      setSettings: () => Promise.resolve(err('INTERNAL'))
    })

    const select = screen.getByRole('combobox', { name: 'Tamaño del texto' })
    await user.selectOptions(select, '175')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(select).toHaveValue('100')
    expect(root.dataset['textSize']).toBe('100')
    expect(store.getSnapshot()).toEqual(DEFAULT_APPEARANCE)
    expect(screen.getByRole('status')).toHaveTextContent('')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si el puente rechaza la promesa, muestra el mensaje genérico', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderSettings({ setSettings: () => Promise.reject(new Error('sin puente')) })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Fuente' }), 'Lexend')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(root.dataset['font']).toBe('segoe')
  })

  it('en inglés británico, al 200 %, con Lexend, espaciado amplio y controles grandes, no pierde nada ni tiene infracciones', async () => {
    const user = userEvent.setup()
    const initial: Appearance = {
      ...DEFAULT_APPEARANCE,
      textSize: '200',
      controlSize: 'large',
      textWeight: 'bold',
      font: 'lexend',
      textSpacing: 'wide'
    }
    renderSettings({ initial, locale: 'en-GB' })

    expect(root.dataset['textSize']).toBe('200')
    expect(root.dataset['controlSize']).toBe('large')
    expect(root.dataset['textSpacing']).toBe('wide')
    for (const label of [
      'Theme',
      'High contrast',
      'Text size',
      'Text weight',
      'Font',
      'Text spacing',
      'Control size',
      'Animations'
    ]) {
      expect(screen.getByRole('combobox', { name: label })).toBeVisible()
    }
    expect(screen.getByRole('combobox', { name: 'Text size' })).toHaveValue('200')
    expect(
      within(screen.getByRole('combobox', { name: 'Text size' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['100%', '125%', '150%', '175%', '200%'])
    expect(
      within(screen.getByRole('combobox', { name: 'High contrast' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['System', 'On', 'Off'])
    expect(screen.getByRole('combobox', { name: 'Text spacing' })).toHaveValue('wide')
    expect(
      within(screen.getByRole('combobox', { name: 'Text spacing' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Normal', 'Wide'])
    await expectNoAxeViolations(document.body, { region: true })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Text size' }), '100%')
    expect(root.dataset['textSize']).toBe('100')
    expect(screen.getByRole('status')).toHaveTextContent('Changes saved.')
  })

  it('en español, al 200 %, con Lexend y espaciado amplio, no pierde nada ni tiene infracciones', async () => {
    const user = userEvent.setup()
    renderSettings({
      initial: { ...DEFAULT_APPEARANCE, textSize: '200', font: 'lexend', textSpacing: 'wide' }
    })

    expect(root.dataset['textSpacing']).toBe('wide')
    expect(root.dataset['font']).toBe('lexend')
    for (const label of ES_LABELS) {
      expect(screen.getByRole('combobox', { name: label })).toBeVisible()
    }
    expect(screen.getByRole('combobox', { name: 'Espaciado del texto' })).toHaveValue('wide')
    await expectNoAxeViolations(document.body, { region: true })

    // Volver al espaciado normal también se guarda y se aplica.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Espaciado del texto' }),
      'Normal'
    )
    expect(root.dataset['textSpacing']).toBe('normal')
    expect(screen.getByRole('status')).toHaveTextContent('Cambios guardados.')
  })
})
