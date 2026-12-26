import { useRef, useSyncExternalStore } from 'react'

/**
 * Colores resueltos para lo que no entiende `var(--…)`: VexFlow (SVG) y la
 * cascada y el teclado (Canvas 2D). ADR 0014 D4 y U2.
 *
 * Las funciones de dibujo **reciben** estos objetos como parámetro y nunca leen
 * CSS: así se prueban con colores de ejemplo, sin DOM (ADR 0011 D4).
 */

/** Colores de la partitura (VexFlow). Siguen al tema. */
export interface ScoreColors {
  bg: string
  ink: string
  inkMuted: string
  selection: string
  draftBg: string
  cursor: string
  noteActive: string
  voice1: string
  voice2: string
}

/**
 * Colores del escenario: cascada y teclado (U2). Valen lo mismo en los dos
 * temas. Las funciones de dibujo del escenario reciben **solo** esto, así que
 * el tipo impide usar el acento u otros colores de la interfaz (U6).
 */
export interface StageColors {
  bg: string
  text: string
  grid: string
  keyWhite: string
  keyBlack: string
  keyBorder: string
  handRight: string
  handLeft: string
  handNone: string
  metronomeBeat: string
  fx: {
    /** Halos por registro, del grave al agudo (U7): `--sona-fx-glow-1` … `-8`. */
    glows: readonly string[]
    spark: string
    /** 0–1. Vale 0 en alto contraste y con movimiento reducido. */
    intensity: number
  }
}

export interface ThemeColors {
  score: ScoreColors
  stage: StageColors
  /** Tema de contraste de Windows activo: los colores son los del sistema (D5). */
  forcedColors: boolean
  /** Alto contraste, de Sona o de Windows: los trazos van más gruesos. */
  highContrast: boolean
}

type ColorToken = string

const SCORE_TOKENS: Record<keyof ScoreColors, ColorToken> = {
  bg: '--sona-color-score-bg',
  ink: '--sona-color-score-ink',
  inkMuted: '--sona-color-score-ink-muted',
  selection: '--sona-color-score-selection',
  draftBg: '--sona-color-score-draft-bg',
  cursor: '--sona-color-score-cursor',
  noteActive: '--sona-color-note-active',
  voice1: '--sona-color-voice-1',
  voice2: '--sona-color-voice-2'
}

const STAGE_TOKENS: Record<Exclude<keyof StageColors, 'fx'>, ColorToken> = {
  bg: '--sona-color-stage-bg',
  text: '--sona-color-stage-text',
  grid: '--sona-color-waterfall-grid',
  keyWhite: '--sona-color-key-white',
  keyBlack: '--sona-color-key-black',
  keyBorder: '--sona-color-key-border',
  handRight: '--sona-color-hand-right',
  handLeft: '--sona-color-hand-left',
  handNone: '--sona-color-hand-none',
  metronomeBeat: '--sona-color-metronome-beat'
}

const FX_GLOW_COUNT = 8

/**
 * Con un tema de contraste de Windows, el SVG y el Canvas no cambian solos
 * (prueba 7 de la ADR): se usan colores del sistema. Las dos manos van en el
 * mismo color y las distingue el relleno (D5).
 */
const FORCED_SCORE: Record<keyof ScoreColors, string> = {
  bg: 'Canvas',
  ink: 'CanvasText',
  inkMuted: 'GrayText',
  selection: 'Highlight',
  draftBg: 'Canvas',
  cursor: 'Highlight',
  noteActive: 'Highlight',
  voice1: 'CanvasText',
  voice2: 'CanvasText'
}

const FORCED_STAGE: Record<Exclude<keyof StageColors, 'fx'>, string> = {
  bg: 'Canvas',
  text: 'CanvasText',
  grid: 'GrayText',
  keyWhite: 'Canvas',
  keyBlack: 'CanvasText',
  keyBorder: 'CanvasText',
  handRight: 'CanvasText',
  handLeft: 'CanvasText',
  handNone: 'GrayText',
  metronomeBeat: 'CanvasText'
}

function isForcedColors(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(forced-colors: active)').matches
    : false
}

/**
 * Resuelve colores con un elemento sonda (prueba 6 de la ADR): se le pone
 * `color: <valor>` y se lee `getComputedStyle(sonda).color`, que el navegador
 * devuelve como `rgb(…)` ya resuelto (también `light-dark()` y los colores del
 * sistema).
 */
function createResolver(container: HTMLElement): {
  resolve: (cssColor: string) => string
  dispose: () => void
} {
  const probe = document.createElement('span')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.display = 'none'
  container.appendChild(probe)
  return {
    resolve: (cssColor) => {
      probe.style.color = ''
      probe.style.color = cssColor
      return getComputedStyle(probe).color
    },
    dispose: () => probe.remove()
  }
}

function mapValues<K extends string>(
  record: Record<K, string>,
  fn: (value: string) => string
): Record<K, string> {
  const result = {} as Record<K, string>
  for (const key of Object.keys(record) as K[]) result[key] = fn(record[key])
  return result
}

/**
 * Lee los colores de partitura y escenario ya resueltos. `container` decide qué
 * tema se resuelve (un contenedor con `color-scheme: dark` da los del oscuro).
 */
export function readThemeColors(container: HTMLElement = document.body): ThemeColors {
  const forcedColors = isForcedColors()
  const { resolve, dispose } = createResolver(container)
  try {
    const fromToken = (token: string): string => resolve(`var(${token})`)
    const score = forcedColors
      ? mapValues(FORCED_SCORE, resolve)
      : mapValues(SCORE_TOKENS, fromToken)
    const stageBase = forcedColors
      ? mapValues(FORCED_STAGE, resolve)
      : mapValues(STAGE_TOKENS, fromToken)
    const rawIntensity = Number.parseFloat(
      getComputedStyle(container).getPropertyValue('--sona-fx-intensity')
    )
    const glows = Array.from({ length: FX_GLOW_COUNT }, (_, i) =>
      forcedColors ? resolve('CanvasText') : fromToken(`--sona-fx-glow-${i + 1}`)
    )
    return {
      score,
      stage: {
        ...stageBase,
        fx: {
          glows,
          spark: forcedColors ? resolve('CanvasText') : fromToken('--sona-fx-spark'),
          intensity: forcedColors || Number.isNaN(rawIntensity) ? 0 : rawIntensity
        }
      },
      forcedColors,
      highContrast: forcedColors || document.documentElement.dataset['contrast'] === 'high'
    }
  } finally {
    dispose()
  }
}

/** Atributos de `<html>` que cambian los colores (y obligan a redibujar). */
const OBSERVED_ATTRIBUTES = ['data-contrast', 'data-motion', 'style', 'class']
const OBSERVED_QUERIES = [
  '(prefers-color-scheme: dark)',
  '(forced-colors: active)',
  '(prefers-contrast: more)'
]

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: OBSERVED_ATTRIBUTES
  })
  const lists =
    typeof window.matchMedia === 'function'
      ? OBSERVED_QUERIES.map((query) => window.matchMedia(query))
      : []
  for (const list of lists) list.addEventListener('change', onChange)
  return () => {
    observer.disconnect()
    for (const list of lists) list.removeEventListener('change', onChange)
  }
}

/**
 * Colores resueltos que se vuelven a leer al cambiar el tema, el contraste o
 * el tema de contraste de Windows. Devuelve el mismo objeto mientras no cambie
 * ningún color (sirve como dependencia de un efecto de dibujo).
 */
export function useThemeColors(container?: HTMLElement | null): ThemeColors {
  const cache = useRef<{ key: string; value: ThemeColors } | null>(null)
  const getSnapshot = (): ThemeColors => {
    const value = readThemeColors(container ?? document.body)
    const key = JSON.stringify(value)
    if (cache.current?.key !== key) cache.current = { key, value }
    return cache.current.value
  }
  return useSyncExternalStore(subscribe, getSnapshot)
}
