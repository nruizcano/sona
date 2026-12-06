/**
 * Tema nativo y fondo de la ventana (ADR 0014 D5).
 *
 * - `ui.theme` → `nativeTheme.themeSource`. Con eso, `prefers-color-scheme` y
 *   `light-dark()` del renderer siguen al tema elegido sin recargar, y también
 *   los menús contextuales y las DevTools.
 * - Fondo de la ventana (`WINDOW_BACKGROUND`) según el tema efectivo
 *   (`nativeTheme.shouldUseDarkColors`) y el contraste efectivo: en
 *   `BrowserWindow({ backgroundColor })` al crearla y con `setBackgroundColor`
 *   cuando cambian el tema, el contraste o el tema del sistema
 *   (`nativeTheme.on('updated')`).
 *
 * Sin Electron: recibe un `nativeTheme` y las ventanas como dependencias para
 * poder testearlo.
 */
import {
  windowBackground,
  type Appearance,
  type EffectiveContrast,
  type EffectiveTheme
} from '@shared/ui/appearance'

/** Lo que se usa de `nativeTheme` de Electron. */
export interface NativeThemeLike {
  themeSource: Appearance['theme']
  readonly shouldUseDarkColors: boolean
  /** En Windows, `true` con un tema de contraste del sistema. */
  readonly shouldUseHighContrastColors: boolean
  on(event: 'updated', listener: () => void): unknown
  removeListener(event: 'updated', listener: () => void): unknown
}

/** Lo que se usa de cada `BrowserWindow`. */
export interface BackgroundTarget {
  setBackgroundColor(color: string): void
  isDestroyed(): boolean
}

/**
 * Contraste efectivo. Con `system` se sigue al sistema, como hace en CSS
 * `prefers-contrast: more` (en Windows, los temas de contraste).
 */
export function resolveContrast(
  preference: Appearance['contrast'],
  systemHighContrast: boolean
): EffectiveContrast {
  if (preference === 'system') return systemHighContrast ? 'high' : 'standard'
  return preference
}

export interface NativeThemeControllerDeps {
  nativeTheme: NativeThemeLike
  /** Ventanas a las que hay que cambiar el fondo (hoy, la principal si existe). */
  getWindows: () => readonly BackgroundTarget[]
}

export interface NativeThemeController {
  /**
   * Aplica unos ajustes: fija `themeSource` (si cambia) y actualiza el fondo de
   * las ventanas. Se llama al arrancar, antes de crear la ventana, y tras cada
   * cambio de `appearance:setSettings`.
   */
  apply(settings: Appearance): void
  /** Tema efectivo ahora mismo. */
  effectiveTheme(): EffectiveTheme
  /** Fondo para `BrowserWindow({ backgroundColor })` con los últimos ajustes aplicados. */
  backgroundColor(): string
  /** Deja de escuchar `nativeTheme.on('updated')`. */
  dispose(): void
}

export function createNativeThemeController(
  deps: NativeThemeControllerDeps,
  initial: Appearance
): NativeThemeController {
  const { nativeTheme } = deps
  let contrastPreference = initial.contrast

  const effectiveTheme = (): EffectiveTheme => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light')
  const backgroundColor = (): string =>
    windowBackground(
      effectiveTheme(),
      resolveContrast(contrastPreference, nativeTheme.shouldUseHighContrastColors)
    )

  let lastColor: string | undefined
  const updateWindows = (): void => {
    const color = backgroundColor()
    if (color === lastColor) return
    lastColor = color
    for (const window of deps.getWindows()) {
      if (!window.isDestroyed()) window.setBackgroundColor(color)
    }
  }

  const apply = (settings: Appearance): void => {
    contrastPreference = settings.contrast
    // Asignar `themeSource` emite `updated` aunque no cambie: solo si cambia.
    if (nativeTheme.themeSource !== settings.theme) nativeTheme.themeSource = settings.theme
    updateWindows()
  }

  // Cambios del tema o del contraste del sistema (con `ui.theme = system` o
  // `ui.contrast = system`) y los que provoca el propio `themeSource`.
  nativeTheme.on('updated', updateWindows)
  apply(initial)

  return {
    apply,
    effectiveTheme,
    backgroundColor,
    dispose: () => {
      nativeTheme.removeListener('updated', updateWindows)
    }
  }
}
