import { describe, expect, it } from 'vitest'
import { WINDOW_BACKGROUND } from '@shared/ui/appearance'
import tokensCss from './tokens.css?raw'
import {
  COLOR_SETS,
  CVD_MATRICES,
  MIN_HAND_DELTA_E,
  contrastRatio,
  deltaE,
  evaluatePairs,
  resolveTokens,
  type ColorSet,
  type Deficiency,
  type PairResult
} from './contrast'

/**
 * Contraste de los tokens de `tokens.css` en los cuatro juegos (ADR 0014 D9 y
 * U5), distancia entre manos con daltonismo y coherencia con el fondo de la
 * ventana (D5).
 */

const tokens = resolveTokens(tokensCss)

/**
 * Pares que hoy NO cumplen con los valores propuestos. No se cambia ningún
 * color sin la aprobación de la autora (U1): el par queda como `it.fails` con
 * su motivo, y la propuesta va en el informe del ticket. Clave:
 * `juego:frente/fondo`.
 */
const KNOWN_FAILURES: Readonly<Record<string, string>> = {}

const label = (result: PairResult): string =>
  `${result.set}: ${result.pair.fg} sobre ${result.pair.bg} (${result.fgHex} / ${result.bgHex}) ` +
  `≥ ${result.required}`

describe('tokens.css', () => {
  it('todos los colores son hexadecimales o de la paleta, con light-dark() salvo el escenario', () => {
    // resolveTokens lanza si no; aquí se comprueba que hay de todo.
    for (const set of COLOR_SETS) {
      expect(Object.keys(tokens[set]).length).toBeGreaterThan(40)
    }
  })

  it('rechaza un token que no es hexadecimal ni de la paleta', () => {
    expect(() => resolveTokens(':root { --sona-color-text: light-dark(red, #000000); }')).toThrow(
      /no es hexadecimal/
    )
  })

  it('rechaza un token de interfaz sin light-dark()', () => {
    expect(() => resolveTokens(':root { --sona-color-text: #000000; }')).toThrow(/light-dark/)
  })

  it('rechaza un token de escenario con light-dark() (U2)', () => {
    expect(() =>
      resolveTokens(':root { --sona-color-stage-bg: light-dark(#ffffff, #000000); }')
    ).toThrow(/escenario/)
  })

  it('el alto contraste hereda lo que no redefine', () => {
    const css = `:root { --sona-palette-1: #f72585; --sona-color-accent: light-dark(var(--sona-palette-1), #000000); }
      :root[data-contrast='high'] { }`
    const sets = resolveTokens(css)
    expect(sets.highLight['accent']).toBe('#F72585')
    expect(sets.highDark['accent']).toBe('#000000')
  })
})

describe('fórmula de contraste de WCAG', () => {
  it('coincide con valores conocidos', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    // Datos de docs/producto/datos-contraste-paleta.md.
    expect(contrastRatio('#F72585', '#0A0A0A')).toBeCloseTo(5.24, 2)
    expect(contrastRatio('#4361EE', '#FFFFFF')).toBeCloseTo(5.02, 2)
    // MI de alto contraste aprobada (U1): 4,57 sobre negro y 4,59 sobre blanco.
    expect(contrastRatio('#4868F5', '#000000')).toBeCloseTo(4.57, 2)
    expect(contrastRatio('#4868F5', '#FFFFFF')).toBeCloseTo(4.59, 2)
  })
})

describe('contraste de los pares (D9, U5)', () => {
  const results = evaluatePairs(tokens)
  const failing = results.filter((r) => KNOWN_FAILURES[`${r.set}:${r.pair.fg}/${r.pair.bg}`])
  const passing = results.filter((r) => !KNOWN_FAILURES[`${r.set}:${r.pair.fg}/${r.pair.bg}`])

  it.each(passing.map((r) => [label(r), r] as const))('%s', (_name, result) => {
    expect(result.ratio, `${result.ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(result.required)
  })

  // Pares que no cumplen con el valor propuesto: pendiente de la autora (ver KNOWN_FAILURES).
  if (failing.length > 0) {
    it.fails.each(failing.map((r) => [label(r), r] as const))('%s', (_name, result) => {
      expect(result.ratio).toBeGreaterThanOrEqual(result.required)
    })
  }

  it('KNOWN_FAILURES no tiene entradas que ya cumplen o que no existen', () => {
    const keys = new Set(results.map((r) => `${r.set}:${r.pair.fg}/${r.pair.bg}`))
    for (const key of Object.keys(KNOWN_FAILURES)) {
      expect(keys.has(key), key).toBe(true)
    }
  })
})

describe('daltonismo: manos (U5)', () => {
  it('la simulación coincide con los datos de la paleta', () => {
    // datos-contraste-paleta.md: ΔE #F72585–#4361EE = 0,340 / 0,170 / 0,262 / 0,357.
    expect(deltaE('#F72585', '#4361EE')).toBeCloseTo(0.34, 2)
    expect(deltaE('#F72585', '#4361EE', 'protanopia')).toBeCloseTo(0.17, 2)
    expect(deltaE('#F72585', '#4361EE', 'deuteranopia')).toBeCloseTo(0.262, 2)
    expect(deltaE('#F72585', '#4361EE', 'tritanopia')).toBeCloseTo(0.357, 2)
  })

  const deficiencies = Object.keys(CVD_MATRICES) as Deficiency[]
  const cases = (['light', 'highLight'] as const satisfies readonly ColorSet[]).flatMap((set) =>
    deficiencies.map((deficiency) => [set, deficiency] as const)
  )

  it.each(cases)(
    '%s: hand-right y hand-left se distinguen con %s (ΔE ≥ 0,10)',
    (set, deficiency) => {
      const distance = deltaE(tokens[set]['hand-right']!, tokens[set]['hand-left']!, deficiency)
      expect(distance).toBeGreaterThanOrEqual(MIN_HAND_DELTA_E)
    }
  )
})

describe('fondo de la ventana (D5)', () => {
  it.each([
    ['standard', 'light', 'light'],
    ['standard', 'dark', 'dark'],
    ['high', 'light', 'highLight'],
    ['high', 'dark', 'highDark']
  ] as const)('WINDOW_BACKGROUND.%s.%s coincide con --sona-color-bg', (contrast, theme, set) => {
    expect(WINDOW_BACKGROUND[contrast][theme].toUpperCase()).toBe(tokens[set]['bg'])
  })
})
