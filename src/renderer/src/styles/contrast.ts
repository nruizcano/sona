/**
 * Comprobación de los tokens de color de `tokens.css` (ADR 0014 D9 y U5).
 *
 * Lo usan `contrast.test.ts` (CI) y la página de muestra (tabla de contrastes
 * en vivo, D7). Código propio a propósito: la fórmula de WCAG son unas líneas y
 * así no depende de ninguna librería.
 */

/** Los cuatro juegos de colores (D5). */
export const COLOR_SETS = ['light', 'dark', 'highLight', 'highDark'] as const
export type ColorSet = (typeof COLOR_SETS)[number]

/** Tokens de escenario (U2): un solo valor, igual en los dos temas. */
export const STAGE_TOKENS = [
  'stage-bg',
  'stage-text',
  'waterfall-grid',
  'key-white',
  'key-black',
  'key-border',
  'hand-right',
  'hand-left',
  'hand-none',
  'metronome-beat'
] as const

/** Colores resueltos por juego: nombre sin `--sona-color-` → `#RRGGBB`. */
export type ResolvedTokens = Record<ColorSet, Record<string, string>>

const HIGH_SELECTOR = ":root[data-contrast='high']"

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Declaraciones `--x: valor` de los bloques `:root` y `:root[data-contrast='high']`. */
function readBlocks(css: string): { base: Map<string, string>; high: Map<string, string> } {
  const base = new Map<string, string>()
  const high = new Map<string, string>()
  const blockPattern = /([^{}]+)\{([^{}]*)\}/g
  for (const match of stripComments(css).matchAll(blockPattern)) {
    const selector = (match[1] ?? '').trim().replaceAll('"', "'")
    const target = selector === ':root' ? base : selector === HIGH_SELECTOR ? high : null
    if (!target) continue
    for (const declaration of (match[2] ?? '').split(';')) {
      const colon = declaration.indexOf(':')
      if (colon < 0) continue
      const name = declaration.slice(0, colon).trim()
      if (name.startsWith('--')) target.set(name, declaration.slice(colon + 1).trim())
    }
  }
  return { base, high }
}

/** Divide por comas de primer nivel (fuera de paréntesis). */
function splitTopLevel(value: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of value) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (char === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else current += char
  }
  parts.push(current.trim())
  return parts
}

const HEX = /^#[0-9a-f]{6}$/i
const PALETTE_REF = /^var\(\s*(--sona-palette-\d+)\s*\)$/

/**
 * Lee `tokens.css` y devuelve los colores `--sona-color-*` de los cuatro
 * juegos. Lanza si un token no es hexadecimal ni una referencia a la paleta,
 * si un token de interfaz no usa `light-dark()` o si uno de escenario sí (U2).
 */
export function resolveTokens(css: string): ResolvedTokens {
  const { base, high } = readBlocks(css)
  const palette = new Map<string, string>()
  for (const [name, value] of base) {
    if (name.startsWith('--sona-palette-')) {
      if (!HEX.test(value)) throw new Error(`${name} no es hexadecimal: ${value}`)
      palette.set(name, value.toUpperCase())
    }
  }

  const side = (token: string, value: string): string => {
    if (HEX.test(value)) return value.toUpperCase()
    const ref = PALETTE_REF.exec(value)?.[1]
    const resolved = ref ? palette.get(ref) : undefined
    if (resolved) return resolved
    throw new Error(`${token}: "${value}" no es hexadecimal ni una referencia a la paleta`)
  }

  const pair = (token: string, value: string): { light: string; dark: string } => {
    const isStage = (STAGE_TOKENS as readonly string[]).includes(token)
    const lightDark = /^light-dark\((.*)\)$/s.exec(value)?.[1]
    if (lightDark === undefined) {
      if (!isStage) throw new Error(`${token} debe usar light-dark(claro, oscuro): ${value}`)
      const single = side(token, value)
      return { light: single, dark: single }
    }
    if (isStage) throw new Error(`${token} es de escenario y lleva un solo valor (U2): ${value}`)
    const [light = '', dark = '', ...rest] = splitTopLevel(lightDark)
    if (rest.length > 0) throw new Error(`${token}: light-dark() con más de dos valores`)
    return { light: side(token, light), dark: side(token, dark) }
  }

  const sets: ResolvedTokens = { light: {}, dark: {}, highLight: {}, highDark: {} }
  for (const [name, value] of base) {
    if (!name.startsWith('--sona-color-')) continue
    const token = name.slice('--sona-color-'.length)
    const standard = pair(token, value)
    const highValue = high.get(name)
    const contrast = highValue === undefined ? standard : pair(token, highValue)
    sets.light[token] = standard.light
    sets.dark[token] = standard.dark
    sets.highLight[token] = contrast.light
    sets.highDark[token] = contrast.dark
  }
  for (const name of high.keys()) {
    if (name.startsWith('--sona-color-') && !base.has(name)) {
      throw new Error(`${name} solo existe en alto contraste: declárala también en :root`)
    }
  }
  return sets
}

// ---------------------------------------------------------------------------
// Contraste WCAG 2.x
// ---------------------------------------------------------------------------

type Rgb = readonly [number, number, number]

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toLinear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearRgb(hex: string): Rgb {
  const [r, g, b] = hexToRgb(hex)
  return [toLinear(r), toLinear(g), toLinear(b)]
}

/** Luminancia relativa de WCAG. */
export function luminance(hex: string): number {
  const [r, g, b] = linearRgb(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Ratio de contraste de WCAG entre dos colores `#RRGGBB`. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

// ---------------------------------------------------------------------------
// Daltonismo: Machado, Oliveira y Fernandes (2009), severidad 1, y ΔE en OKLab
// ---------------------------------------------------------------------------

type Matrix = readonly [Rgb, Rgb, Rgb]

export const CVD_MATRICES = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998]
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881]
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039]
  ]
} as const satisfies Record<string, Matrix>
export type Deficiency = keyof typeof CVD_MATRICES

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))

function simulate(rgb: Rgb, matrix: Matrix): Rgb {
  const [r, g, b] = rgb
  const row = (m: Rgb): number => clamp01(m[0] * r + m[1] * g + m[2] * b)
  return [row(matrix[0]), row(matrix[1]), row(matrix[2])]
}

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

/** ΔE en OKLab entre dos colores, en visión normal o con una deficiencia simulada. */
export function deltaE(a: string, b: string, deficiency?: Deficiency): number {
  const view = (hex: string): Rgb => {
    const rgb = linearRgb(hex)
    return oklab(deficiency ? simulate(rgb, CVD_MATRICES[deficiency]) : rgb)
  }
  const [l1, a1, b1] = view(a)
  const [l2, a2, b2] = view(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

// ---------------------------------------------------------------------------
// Pares que se comprueban (D9 y U5)
// ---------------------------------------------------------------------------

/** Clase de par → umbral estándar y de alto contraste. */
export const THRESHOLDS = {
  text: { standard: 4.5, high: 7 },
  largeText: { standard: 3, high: 4.5 },
  graphic: { standard: 3, high: 4.5 }
} as const
export type PairKind = keyof typeof THRESHOLDS

export interface ContrastPair {
  fg: string
  bg: string
  kind: PairKind
  /** Juegos en los que no se mide (p. ej. manos sobre las teclas en alto contraste, U5). */
  skip?: readonly ColorSet[]
}

const SURFACES = ['bg', 'surface', 'surface-raised', 'surface-sunken'] as const
const HIGH_SETS: readonly ColorSet[] = ['highLight', 'highDark']

const on = (fgs: readonly string[], bgs: readonly string[], kind: PairKind): ContrastPair[] =>
  fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, kind })))

export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  // Texto de la interfaz.
  ...on(['text', 'text-muted'], SURFACES, 'text'),
  ...on(['text'], ['selection'], 'text'),
  ...on(['text-on-accent'], ['accent', 'accent-hover', 'accent-active'], 'text'),
  ...on(['text-on-danger'], ['danger'], 'text'),
  // El acento también se usa como texto (enlaces, botón discreto).
  ...on(['accent'], SURFACES, 'text'),
  // Estados: texto o icono sobre su fondo y sobre las superficies.
  ...(['danger', 'warning', 'success', 'info'] as const).flatMap((state) => [
    ...on([state], ['bg', 'surface', 'surface-raised', `${state}-surface`], 'text'),
    ...on(['text'], [`${state}-surface`], 'text')
  ]),
  // Procedencia (etiqueta pequeña con texto).
  ...on(
    ['provenance-source', 'provenance-ai', 'provenance-user'],
    ['bg', 'surface', 'surface-raised'],
    'text'
  ),
  // Límites de controles y foco (WCAG 1.4.11).
  ...on(['border-control', 'focus-ring'], SURFACES, 'graphic'),
  // Partitura (U5).
  ...on(
    ['voice-1', 'voice-2', 'score-ink', 'score-ink-muted', 'note-active', 'score-cursor'],
    ['score-bg'],
    'graphic'
  ),
  ...on(['score-ink'], ['score-selection'], 'graphic'),
  // Escenario (U5).
  ...on(['hand-right', 'hand-left', 'hand-none'], ['stage-bg'], 'graphic'),
  ...on(['hand-right', 'hand-left', 'hand-none'], ['key-white', 'key-black'], 'graphic').map(
    (pair) => ({ ...pair, skip: HIGH_SETS })
  ),
  { fg: 'key-black', bg: 'key-white', kind: 'graphic' },
  { fg: 'key-white', bg: 'key-black', kind: 'graphic' },
  { fg: 'stage-text', bg: 'stage-bg', kind: 'text' },
  { fg: 'metronome-beat', bg: 'stage-bg', kind: 'graphic' }
]

export interface PairResult {
  set: ColorSet
  pair: ContrastPair
  fgHex: string
  bgHex: string
  ratio: number
  required: number
  passes: boolean
}

/** Umbral de un par en un juego. */
export function requiredRatio(kind: PairKind, set: ColorSet): number {
  return HIGH_SETS.includes(set) ? THRESHOLDS[kind].high : THRESHOLDS[kind].standard
}

/** Calcula todos los pares en todos los juegos (los omitidos no aparecen). */
export function evaluatePairs(
  tokens: ResolvedTokens,
  pairs: readonly ContrastPair[] = CONTRAST_PAIRS
): PairResult[] {
  return COLOR_SETS.flatMap((set) =>
    pairs
      .filter((pair) => !pair.skip?.includes(set))
      .map((pair) => {
        const fgHex = tokens[set][pair.fg]
        const bgHex = tokens[set][pair.bg]
        if (!fgHex || !bgHex)
          throw new Error(`Par con un token que no existe: ${pair.fg}/${pair.bg}`)
        const ratio = contrastRatio(fgHex, bgHex)
        const required = requiredRatio(pair.kind, set)
        return { set, pair, fgHex, bgHex, ratio, required, passes: ratio >= required }
      })
  )
}

/** Distancia mínima entre manos con daltonismo simulado (`colores-musicales.md`, U5). */
export const MIN_HAND_DELTA_E = 0.1
