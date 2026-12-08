import { afterEach, describe, expect, it } from 'vitest'
import themeCss from './theme.css?raw'
import tokensCss from './tokens.css?raw'

/**
 * Espaciado del texto (SONA-44, WCAG 1.4.12). jsdom no aplica Tailwind ni
 * resuelve `var()`, así que se comprueba por partes:
 * - los valores de los tokens en `tokens.css` (normal y amplio);
 * - que jsdom aplica el bloque `data-text-spacing='wide'` a `<html>`;
 * - que `theme.css` usa los tokens en la base para todo el texto;
 * - que ningún componente fija el interlineado o el espaciado ni recorta texto.
 */

const SPACING_TOKENS = [
  '--sona-leading-tight',
  '--sona-leading-body',
  '--sona-tracking-body',
  '--sona-word-spacing',
  '--sona-paragraph-spacing'
] as const

/** Declaraciones `--sona-*` del primer bloque cuyo selector es exactamente `selector`. */
function blockTokens(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`No está el bloque ${selector}`)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
  const tokens: Record<string, string> = {}
  for (const match of body.matchAll(/(--sona-[\w-]+):\s*([^;]+);/g)) {
    const [, name, value] = match
    if (name && value) tokens[name] = value.trim()
  }
  return tokens
}

/** Número de un valor `1.5` o `0.12em` (falla si la unidad no es la esperada). */
function amount(value: string | undefined, unit: '' | 'em'): number {
  const match = new RegExp(`^(\\d+(?:\\.\\d+)?)${unit}$`).exec(value ?? '')
  if (!match?.[1]) throw new Error(`"${value}" no es un número en "${unit || 'sin unidad'}"`)
  return Number(match[1])
}

const normal = blockTokens(tokensCss, ':root')
const wide = blockTokens(tokensCss, ":root[data-text-spacing='wide']")

describe('tokens del espaciado del texto', () => {
  it('el espaciado normal deja el texto como estaba', () => {
    expect(normal['--sona-leading-body']).toBe(normal['--sona-leading-normal'])
    expect(normal['--sona-tracking-body']).toBe('normal')
    expect(normal['--sona-word-spacing']).toBe('normal')
    expect(normal['--sona-paragraph-spacing']).toBe('0')
  })

  it('el amplio cumple los mínimos de WCAG 1.4.12, también en los títulos', () => {
    expect(Object.keys(wide).sort()).toEqual([...SPACING_TOKENS].sort())
    expect(amount(wide['--sona-leading-tight'], '')).toBeGreaterThanOrEqual(1.5)
    expect(amount(wide['--sona-leading-body'], '')).toBeGreaterThanOrEqual(1.5)
    // Con el interlineado normal ya en 1,5, el amplio tiene que notarse.
    expect(amount(wide['--sona-leading-body'], '')).toBeGreaterThan(
      amount(normal['--sona-leading-body'], '')
    )
    // En em: cada elemento los calcula con su propio tamaño de letra.
    expect(amount(wide['--sona-tracking-body'], 'em')).toBeGreaterThanOrEqual(0.12)
    expect(amount(wide['--sona-word-spacing'], 'em')).toBeGreaterThanOrEqual(0.16)
    expect(amount(wide['--sona-paragraph-spacing'], 'em')).toBeGreaterThanOrEqual(2)
  })
})

describe('aplicación en <html> (jsdom)', () => {
  let style: HTMLStyleElement | null = null

  afterEach(() => {
    style?.remove()
    style = null
    document.documentElement.removeAttribute('data-text-spacing')
  })

  function computedToken(name: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  }

  it('data-text-spacing="wide" cambia los tokens y "normal" los devuelve', () => {
    style = document.createElement('style')
    style.textContent = tokensCss
    document.head.append(style)
    const root = document.documentElement

    root.setAttribute('data-text-spacing', 'normal')
    expect(computedToken('--sona-tracking-body')).toBe('normal')
    expect(computedToken('--sona-leading-body')).toBe('1.5')

    root.setAttribute('data-text-spacing', 'wide')
    for (const name of SPACING_TOKENS) expect(computedToken(name)).toBe(wide[name])
  })
})

describe('theme.css aplica los tokens a todo el texto', () => {
  it('el interlineado de <html> y de las clases de texto sale de los tokens', () => {
    expect(themeCss).toMatch(/html \{[^}]*line-height: var\(--sona-leading-body\);/)
    for (const size of ['xs', 'sm', 'base', 'lg']) {
      expect(themeCss).toContain(`--text-${size}--line-height: var(--sona-leading-body);`)
    }
    for (const size of ['xl', '2xl']) {
      expect(themeCss).toContain(`--text-${size}--line-height: var(--sona-leading-tight);`)
    }
    expect(themeCss).toMatch(/h4 \{[^}]*line-height: var\(--sona-leading-tight\);/)
  })

  it('el espacio entre letras y palabras se pone en cada elemento, incluidos los controles', () => {
    const rule = /\*,\s*::before,[^{]*\{([^}]*)\}/.exec(themeCss)
    expect(rule?.[0]).toMatch(/\binput,/)
    expect(rule?.[0]).toMatch(/\bselect,/)
    expect(rule?.[0]).toMatch(/\bbutton,/)
    expect(rule?.[1]).toContain('letter-spacing: var(--sona-tracking-body);')
    expect(rule?.[1]).toContain('word-spacing: var(--sona-word-spacing);')
  })

  it('separa los párrafos con el token', () => {
    expect(themeCss).toMatch(
      /:where\(p\) \+ :where\(p, ul, ol, dl\) \{\s*margin-block-start: var\(--sona-paragraph-spacing\);/
    )
  })
})

/** Fuentes del renderer (sin los tests), para buscar clases que recorten texto. */
const SOURCES = import.meta.glob<string>(['../**/*.tsx', '../**/*.ts', '!../**/*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true
})

describe('ningún componente rompe el espaciado amplio', () => {
  it('no hay interlineado ni espaciado fijos, ni texto recortado', () => {
    const forbidden =
      /(?<![\w-])(leading-(?!normal\b|tight\b)[\w[\]().-]+|tracking-[\w[\]().-]+|truncate|line-clamp-[\w[\]]+|text-ellipsis|overflow-hidden|overflow-clip)(?![\w-])/g
    const found = Object.entries(SOURCES).flatMap(([file, code]) =>
      [...code.matchAll(forbidden)].map((match) => `${file}: ${match[0]}`)
    )
    expect(found).toEqual([])
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20)
  })
})
