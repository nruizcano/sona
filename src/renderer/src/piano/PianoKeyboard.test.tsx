import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import type { StageColors } from '../theme/colors'
import type { KeyHand } from './keyColor'
import { PianoKeyboard } from './PianoKeyboard'

/**
 * Colores de ejemplo (ADR 0011 D4): las funciones de dibujo no leen CSS. Son
 * cadenas opacas para el componente; basta con que sean distintas.
 */
const COLORS: StageColors = {
  bg: 'stage-bg',
  text: 'stage-text',
  grid: 'grid',
  keyWhite: 'key-white',
  keyBlack: 'key-black',
  keyBorder: 'key-border',
  handRight: 'hand-right',
  handLeft: 'hand-left',
  handNone: 'hand-none',
  metronomeBeat: 'metronome-beat',
  fx: { glows: [], spark: 'spark', intensity: 0 }
}

function keyOf(container: HTMLElement, midi: number): Element {
  const key = container.querySelector(`[data-note="${midi}"]`)
  if (!key) throw new Error(`No hay tecla ${midi}`)
  return key
}

describe('PianoKeyboard', () => {
  it('es una imagen con nombre fijo y dibuja las 88 teclas', async () => {
    const { container } = renderWithProviders(
      <PianoKeyboard colors={COLORS} active={new Map()} label="Teclado de prueba" />
    )
    expect(screen.getByRole('img', { name: 'Teclado de prueba' })).toBeInTheDocument()
    expect(container.querySelectorAll('[data-note]')).toHaveLength(88)
    await expectNoAxeViolations(container)
  })

  it('marca las teclas activas con su mano: relleno y marca inferior en tinta', () => {
    const active = new Map<number, KeyHand>([
      [60, 'right'],
      [61, 'left'],
      [62, 'none']
    ])
    const { container } = renderWithProviders(
      <PianoKeyboard colors={COLORS} active={active} label="Teclado" />
    )
    expect(keyOf(container, 60)).toHaveAttribute('data-active', 'right')
    expect(keyOf(container, 61)).toHaveAttribute('data-active', 'left')
    expect(keyOf(container, 62)).toHaveAttribute('data-active', 'none')
    expect(keyOf(container, 63)).not.toHaveAttribute('data-active')

    // Tecla blanca de la MD: relleno rosa y marca sólida en key-black.
    const [, fill, mark] = [...keyOf(container, 60).querySelectorAll('rect')]
    expect(fill).toHaveAttribute('fill', COLORS.handRight)
    expect(mark).toHaveAttribute('fill', COLORS.keyBlack)
    // Tecla negra de la MI: marca rayada (patrón) en lugar de sólida.
    const leftMark = [...keyOf(container, 61).querySelectorAll('rect')][2]
    expect(leftMark?.getAttribute('fill')).toMatch(/^url\(#.+-hatch-black\)$/)
    // Sin mano: relleno hand-none.
    expect([...keyOf(container, 62).querySelectorAll('rect')][1]).toHaveAttribute(
      'fill',
      COLORS.handNone
    )
  })

  it('pinta los rótulos fuera de la imagen y ocultos al lector de pantalla', () => {
    renderWithProviders(
      <PianoKeyboard
        colors={COLORS}
        active={new Map()}
        label="Teclado"
        labels={[{ note: 60, text: 'Do4' }]}
      />
    )
    const label = screen.getByText('Do4')
    expect(label.closest('[aria-hidden="true"]')).not.toBeNull()
  })
})
