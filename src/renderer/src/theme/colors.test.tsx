import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readThemeColors, useThemeColors } from './colors'

// Hoja de estilo mínima con valores de ejemplo (no los de tokens.css: aquí se
// prueba el mecanismo, no la paleta).
const CSS = `
:root {
  --sona-color-score-ink: #112233;
  --sona-color-stage-bg: #0a0a0a;
  --sona-color-hand-right: #f72585;
  --sona-fx-glow-1: #7209b7;
  --sona-fx-intensity: 1;
}
:root[data-contrast='high'] {
  --sona-color-score-ink: #000000;
  --sona-fx-intensity: 0;
}
`

let style: HTMLStyleElement

beforeEach(() => {
  style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)
})

afterEach(() => {
  style.remove()
  document.documentElement.removeAttribute('data-contrast')
})

describe('readThemeColors', () => {
  it('resuelve los tokens a rgb() y no deja la sonda en el DOM', () => {
    const colors = readThemeColors()
    expect(colors.score.ink).toBe('rgb(17, 34, 51)')
    expect(colors.stage.bg).toBe('rgb(10, 10, 10)')
    expect(colors.stage.handRight).toBe('rgb(247, 37, 133)')
    expect(colors.stage.fx.glows).toHaveLength(8)
    expect(colors.stage.fx.glows[0]).toBe('rgb(114, 9, 183)')
    expect(colors.stage.fx.intensity).toBe(1)
    expect(colors.forcedColors).toBe(false)
    expect(document.body.querySelector('span[aria-hidden]')).toBeNull()
  })

  it('sigue a data-contrast', () => {
    document.documentElement.setAttribute('data-contrast', 'high')
    const colors = readThemeColors()
    expect(colors.score.ink).toBe('rgb(0, 0, 0)')
    expect(colors.stage.fx.intensity).toBe(0)
  })

  it('con forced-colors usa colores del sistema y apaga los efectos', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(forced-colors: active)',
      addEventListener: () => {},
      removeEventListener: () => {}
    }))
    const colors = readThemeColors()
    expect(colors.forcedColors).toBe(true)
    // Las dos manos en el mismo color: las distingue el relleno (D5).
    expect(colors.stage.handRight).toBe(colors.stage.handLeft)
    expect(colors.stage.fx.intensity).toBe(0)
  })
})

function InkProbe(): React.JSX.Element {
  return <p>{useThemeColors().score.ink}</p>
}

describe('useThemeColors', () => {
  it('vuelve a leer al cambiar el contraste', async () => {
    render(<InkProbe />)
    expect(screen.getByText('rgb(17, 34, 51)')).toBeInTheDocument()
    await act(async () => {
      document.documentElement.setAttribute('data-contrast', 'high')
      await Promise.resolve()
    })
    expect(screen.getByText('rgb(0, 0, 0)')).toBeInTheDocument()
  })
})
