import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE, type Appearance } from '@shared/ui/appearance'
import {
  createNativeThemeController,
  resolveContrast,
  type BackgroundTarget,
  type NativeThemeLike
} from './nativeTheme'

/**
 * `nativeTheme` falso: `shouldUseDarkColors` sigue a `themeSource` o, con
 * `system`, al tema del sistema; asignar `themeSource` emite `updated` (como en
 * Electron).
 */
function fakeNativeTheme(system: { dark: boolean; highContrast: boolean }) {
  const listeners = new Set<() => void>()
  let source: Appearance['theme'] = 'system'
  const emitUpdated = (): void => {
    for (const listener of listeners) listener()
  }
  const theme: NativeThemeLike & { assignments: number } = {
    assignments: 0,
    get themeSource() {
      return source
    },
    set themeSource(value) {
      source = value
      theme.assignments += 1
      emitUpdated()
    },
    get shouldUseDarkColors() {
      return source === 'system' ? system.dark : source === 'dark'
    },
    get shouldUseHighContrastColors() {
      return system.highContrast
    },
    on: (_event, listener) => listeners.add(listener),
    removeListener: (_event, listener) => listeners.delete(listener)
  }
  return {
    theme,
    listeners,
    /** Simula un cambio del tema o del contraste de Windows. */
    changeSystem(next: Partial<typeof system>) {
      Object.assign(system, next)
      emitUpdated()
    }
  }
}

function fakeWindow(destroyed = false) {
  return {
    setBackgroundColor: vi.fn<BackgroundTarget['setBackgroundColor']>(),
    isDestroyed: () => destroyed
  }
}

const settings = (patch: Partial<Appearance>): Appearance => ({ ...DEFAULT_APPEARANCE, ...patch })

describe('resolveContrast', () => {
  it('con system sigue al sistema; si no, la preferencia', () => {
    expect(resolveContrast('system', true)).toBe('high')
    expect(resolveContrast('system', false)).toBe('standard')
    expect(resolveContrast('high', false)).toBe('high')
    expect(resolveContrast('standard', true)).toBe('standard')
  })
})

describe('createNativeThemeController (ADR 0014 D5)', () => {
  it('al arrancar fija themeSource y da el fondo del tema efectivo', () => {
    const fake = fakeNativeTheme({ dark: false, highContrast: false })
    const controller = createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [] },
      settings({ theme: 'dark' })
    )
    expect(fake.theme.themeSource).toBe('dark')
    expect(controller.effectiveTheme()).toBe('dark')
    expect(controller.backgroundColor()).toBe('#0A0A0A')
  })

  it.each([
    [{ theme: 'light' }, '#F5F5F5'],
    [{ theme: 'dark' }, '#0A0A0A'],
    [{ theme: 'light', contrast: 'high' }, '#FFFFFF'],
    [{ theme: 'dark', contrast: 'high' }, '#000000'],
    [{ theme: 'system' }, '#0A0A0A']
  ] as const)('%j → fondo %s', (patch, color) => {
    const fake = fakeNativeTheme({ dark: true, highContrast: false })
    const controller = createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [] },
      settings(patch)
    )
    expect(controller.backgroundColor()).toBe(color)
  })

  it('no reasigna themeSource si no cambia (evita un updated de más)', () => {
    const fake = fakeNativeTheme({ dark: true, highContrast: false })
    const controller = createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [] },
      settings({})
    )
    expect(fake.theme.assignments).toBe(0)
    controller.apply(settings({ textSize: '150' }))
    expect(fake.theme.assignments).toBe(0)
  })

  it('al cambiar tema o contraste, cambia el fondo de la ventana', () => {
    const fake = fakeNativeTheme({ dark: true, highContrast: false })
    const window = fakeWindow()
    const controller = createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [window] },
      settings({})
    )
    controller.apply(settings({ theme: 'light' }))
    expect(fake.theme.themeSource).toBe('light')
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#F5F5F5')
    controller.apply(settings({ theme: 'light', contrast: 'high' }))
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#FFFFFF')
    // Un ajuste que no afecta al fondo no vuelve a llamar.
    const calls = window.setBackgroundColor.mock.calls.length
    controller.apply(settings({ theme: 'light', contrast: 'high', font: 'lexend' }))
    expect(window.setBackgroundColor).toHaveBeenCalledTimes(calls)
  })

  it('con system, sigue los cambios del tema y del contraste de Windows', () => {
    const fake = fakeNativeTheme({ dark: false, highContrast: false })
    const window = fakeWindow()
    createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [window] },
      settings({})
    )
    fake.changeSystem({ dark: true })
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#0A0A0A')
    fake.changeSystem({ highContrast: true })
    expect(window.setBackgroundColor).toHaveBeenLastCalledWith('#000000')
  })

  it('con un tema fijo, un cambio del sistema no mueve el fondo', () => {
    const fake = fakeNativeTheme({ dark: false, highContrast: false })
    const window = fakeWindow()
    createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [window] },
      settings({ theme: 'light', contrast: 'standard' })
    )
    window.setBackgroundColor.mockClear()
    fake.changeSystem({ dark: true, highContrast: true })
    expect(window.setBackgroundColor).not.toHaveBeenCalled()
  })

  it('no toca ventanas destruidas y dispose deja de escuchar', () => {
    const fake = fakeNativeTheme({ dark: false, highContrast: false })
    const destroyed = fakeWindow(true)
    const controller = createNativeThemeController(
      { nativeTheme: fake.theme, getWindows: () => [destroyed] },
      settings({})
    )
    fake.changeSystem({ dark: true })
    expect(destroyed.setBackgroundColor).not.toHaveBeenCalled()
    controller.dispose()
    expect(fake.listeners.size).toBe(0)
  })
})
