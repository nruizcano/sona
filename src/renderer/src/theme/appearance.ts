import {
  DEFAULT_APPEARANCE,
  type Appearance,
  type EffectiveContrast,
  type FontChoice
} from '@shared/ui/appearance'
import type { SonaApi } from '@shared/ipc/api'

/**
 * Ajustes de "Apariencia y accesibilidad" en el renderer (ADR 0014 D5 y D6).
 *
 * `applyAppearance` pone en `<html>` los atributos `data-*` que leen
 * `tokens.css` y `theme.css`. Los valores `system` (contraste y movimiento) se
 * resuelven aquí con las *media queries* de Windows y se vuelven a resolver si
 * cambian. El tema (claro / oscuro) **no** pasa por aquí: lo fija `main` con
 * `nativeTheme.themeSource` y el CSS lo sigue con `light-dark()` (D5).
 */

/** Atributos de `<html>` que gestiona `applyAppearance`. */
export const APPEARANCE_ATTRIBUTES = [
  'data-contrast',
  'data-text-size',
  'data-text-weight',
  'data-font',
  'data-control-size',
  'data-motion'
] as const
export type AppearanceAttribute = (typeof APPEARANCE_ATTRIBUTES)[number]

/** Preferencias del sistema que resuelven los valores `system`. */
export interface SystemPreferences {
  /** `prefers-reduced-motion: reduce` ("Efectos de animación" desactivados en Windows). */
  reducedMotion: boolean
  /** `prefers-contrast: more`. */
  moreContrast: boolean
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const MORE_CONTRAST_QUERY = '(prefers-contrast: more)'

/** Contraste efectivo (sin `system`). */
export function resolveContrast(
  appearance: Pick<Appearance, 'contrast'>,
  system: SystemPreferences
): EffectiveContrast {
  if (appearance.contrast === 'system') return system.moreContrast ? 'high' : 'standard'
  return appearance.contrast
}

/** Movimiento efectivo (sin `system`). */
export function resolveMotion(
  appearance: Pick<Appearance, 'motion'>,
  system: SystemPreferences
): 'reduce' | 'normal' {
  if (appearance.motion === 'system') return system.reducedMotion ? 'reduce' : 'normal'
  return appearance.motion
}

/** Valores de los atributos `data-*` para unos ajustes y unas preferencias del sistema. */
export function appearanceAttributes(
  appearance: Appearance,
  system: SystemPreferences
): Record<AppearanceAttribute, string> {
  return {
    'data-contrast': resolveContrast(appearance, system),
    'data-text-size': appearance.textSize,
    'data-text-weight': appearance.textWeight,
    'data-font': appearance.font,
    'data-control-size': appearance.controlSize,
    'data-motion': resolveMotion(appearance, system)
  }
}

type MatchMedia = (query: string) => MediaQueryList

function getMatchMedia(): MatchMedia | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null
}

/** Lee las preferencias del sistema (en jsdom, sin `matchMedia`, ninguna). */
export function readSystemPreferences(matchMedia = getMatchMedia()): SystemPreferences {
  return {
    reducedMotion: matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false,
    moreContrast: matchMedia?.(MORE_CONTRAST_QUERY).matches ?? false
  }
}

function setAttributes(root: HTMLElement, attributes: Record<AppearanceAttribute, string>): void {
  for (const name of APPEARANCE_ATTRIBUTES) {
    if (root.getAttribute(name) !== attributes[name]) root.setAttribute(name, attributes[name])
  }
}

/**
 * Aplica los ajustes a `root` (normalmente `document.documentElement`) y se
 * suscribe a los cambios del sistema mientras haya valores `system`. Devuelve
 * la función que cancela la suscripción.
 */
export function applyAppearance(
  root: HTMLElement,
  appearance: Appearance,
  matchMedia = getMatchMedia()
): () => void {
  const apply = (): void => {
    setAttributes(root, appearanceAttributes(appearance, readSystemPreferences(matchMedia)))
  }
  apply()

  if (!matchMedia) return () => {}
  const queries = [
    appearance.contrast === 'system' ? MORE_CONTRAST_QUERY : null,
    appearance.motion === 'system' ? REDUCED_MOTION_QUERY : null
  ].filter((query): query is string => query !== null)
  const lists = queries.map((query) => matchMedia(query))
  for (const list of lists) list.addEventListener('change', apply)
  return () => {
    for (const list of lists) list.removeEventListener('change', apply)
  }
}

/** Guarda los atributos actuales de `root` para restaurarlos después (página de muestra). */
export function snapshotAppearance(root: HTMLElement): () => void {
  const saved = APPEARANCE_ATTRIBUTES.map((name) => [name, root.getAttribute(name)] as const)
  return () => {
    for (const [name, value] of saved) {
      if (value === null) root.removeAttribute(name)
      else root.setAttribute(name, value)
    }
  }
}

/** Familia CSS de cada fuente elegible (la que hay que esperar antes del primer render). */
export const FONT_FAMILIES: Readonly<Record<FontChoice, string | null>> = {
  // Segoe UI es del sistema: no hay nada que cargar.
  segoe: null,
  atkinson: 'Atkinson Hyperlegible Next',
  lexend: 'Lexend'
}

/**
 * Espera a que la fuente elegida esté cargada, como mucho `timeoutMs` (D6:
 * 300 ms), para que la primera pantalla no cambie de fuente. Nunca rechaza.
 */
export async function waitForFont(
  font: FontChoice,
  fonts: Pick<FontFaceSet, 'load'> | undefined = document.fonts,
  timeoutMs = 300
): Promise<void> {
  const family = FONT_FAMILIES[font]
  if (!family || !fonts) return
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs)
  })
  try {
    await Promise.race([fonts.load(`1rem "${family}"`).then(() => undefined), timeout])
  } catch (error) {
    console.error(`[apariencia] no se pudo cargar la fuente ${family}`, error)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Lee los ajustes de apariencia antes del primer render (`main.tsx`). Si la
 * llamada falla, valores por defecto (como con el idioma, D6). Nunca rechaza.
 */
export async function loadAppearanceSettings(
  api: Pick<SonaApi, 'appearance'>
): Promise<Appearance> {
  try {
    const result = await api.appearance.getSettings()
    if (result.ok) return result.value
    console.error(`[ipc] appearance:getSettings: ${result.error.code}`, result.error.message)
  } catch (error) {
    console.error('[ipc] appearance:getSettings rechazada', error)
  }
  return { ...DEFAULT_APPEARANCE }
}
