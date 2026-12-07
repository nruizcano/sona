import { describe, expect, it } from 'vitest'
import { isNarrowLayout, NARROW_LAYOUT_MAX_REM } from './narrowLayout'

describe('isNarrowLayout (ADR 0014 D6: barra plegada al subir el texto)', () => {
  it.each([
    // Ventana mínima (960 px) con cada tamaño de texto: la raíz mide 16 px × escala.
    [960, 16, false],
    [960, 20, false],
    [960, 24, true],
    [960, 28, true],
    [960, 32, true],
    // Ventana grande al 200 %.
    [1920, 32, false]
  ])('%i px con la raíz a %i px → %s', (width, rootFont, narrow) => {
    expect(isNarrowLayout(width, rootFont)).toBe(narrow)
  })

  it(`el umbral son ${NARROW_LAYOUT_MAX_REM} rem`, () => {
    expect(isNarrowLayout(NARROW_LAYOUT_MAX_REM * 16, 16)).toBe(false)
    expect(isNarrowLayout(NARROW_LAYOUT_MAX_REM * 16 - 1, 16)).toBe(true)
  })

  it('si no se puede leer el tamaño de la raíz, usa 16 px', () => {
    expect(isNarrowLayout(960, Number.NaN)).toBe(false)
    expect(isNarrowLayout(700, 0)).toBe(true)
  })
})
