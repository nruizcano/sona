import { describe, expect, it, vi } from 'vitest'
import type { StageColors } from '../theme/colors'
import { drawKeyboard, drawWaterfall } from './draw'
import { KEYBOARD, KEYS_BY_MIDI, waterfallSpeed, type StageFrame, type StageNote } from './stage'

const COLORS: StageColors = {
  bg: 'bg',
  text: 'text',
  grid: 'grid',
  keyWhite: 'white',
  keyBlack: 'black',
  keyBorder: 'border',
  handRight: 'right',
  handLeft: 'left',
  handNone: 'none',
  metronomeBeat: 'beat',
  fx: { glows: [], spark: 'spark', intensity: 0 }
}
// Escala 1: las medidas son las de `layoutKeyboard`.
const SIZE = { width: KEYBOARD.width, height: 400 }
const SPEED = waterfallSpeed(SIZE.height)

interface Shape {
  color: string
  x: number
  y: number
  width: number
  height: number
}

/** Contexto que apunta lo que se rellena y se traza. */
function recorder() {
  const fills: Shape[] = []
  const strokes: (Shape & { lineWidth: number })[] = []
  let path: Omit<Shape, 'color'> | null = null
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    beginPath: () => (path = null),
    roundRect: (x: number, y: number, width: number, height: number) =>
      (path = { x, y, width, height }),
    fill: () => path && fills.push({ color: ctx.fillStyle, ...path }),
    stroke: () =>
      path && strokes.push({ color: ctx.strokeStyle, lineWidth: ctx.lineWidth, ...path }),
    fillRect: (x: number, y: number, width: number, height: number) =>
      fills.push({ color: ctx.fillStyle, x, y, width, height }),
    strokeRect: vi.fn()
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills, strokes, lines: ctx.lineTo }
}

function drawNote(
  direction: StageFrame['direction'],
  time: number,
  note: Partial<StageNote>,
  bold = false
) {
  const record = recorder()
  const notes: StageNote[] = [{ midi: 60, hand: 'right', start: 1, end: 2, ...note }]
  drawWaterfall(record.ctx, SIZE, { direction, time, notes, keys: new Map() }, COLORS, bold)
  return record
}
const bar = (fills: Shape[], color: string) => fills.find((shape) => shape.color === color)

describe('cascada (SONA-67)', () => {
  it('al tocar, la nota crece desde su tecla y al soltarla sube', () => {
    const held = bar(drawNote('up', 1.5, { end: null }).fills, 'right')!
    expect(held.y + held.height).toBe(SIZE.height)
    expect(held.height).toBeCloseTo(SPEED / 2)
    const key = KEYS_BY_MIDI.get(60)!
    expect(held.x).toBeGreaterThanOrEqual(key.x)
    expect(held.x + held.width).toBeLessThanOrEqual(key.x + key.width)

    const released = bar(drawNote('up', 3, {}).fills, 'right')!
    expect(released.y + released.height).toBeCloseTo(SIZE.height - SPEED)
    expect(released.height).toBeCloseTo(SPEED)
  })

  it('al caer, la nota llega a su tecla justo cuando suena', () => {
    const before = bar(drawNote('down', 0, {}).fills, 'right')!
    expect(before.y + before.height).toBeCloseTo(SIZE.height - SPEED)
    const landing = bar(drawNote('down', 1, {}).fills, 'right')!
    expect(landing.y + landing.height).toBeCloseTo(SIZE.height)
    expect(landing.height).toBeCloseTo(SPEED)
  })

  it('cada mano tiene su relleno: MD sólida, MI con contorno y rayas', () => {
    const right = drawNote('down', 0, {})
    expect(right.strokes).toHaveLength(0)
    expect(right.lines).not.toHaveBeenCalled()

    const left = drawNote('down', 0, { hand: 'left' })
    expect(left.strokes).toMatchObject([{ color: 'left', lineWidth: 2 }])
    // Las rayas no se salen de la barra.
    const { y, height } = bar(left.fills, 'left')!
    expect(left.lines).toHaveBeenCalled()
    for (const [, lineY] of left.lines.mock.calls as [number, number][]) {
      expect(lineY).toBeGreaterThanOrEqual(y - 0.001)
      expect(lineY).toBeLessThanOrEqual(y + height)
    }
    expect(drawNote('down', 0, { hand: 'left' }, true).strokes[0]?.lineWidth).toBe(3)
  })

  it('sin mano lleva un borde claro, más grueso en alto contraste', () => {
    expect(drawNote('down', 0, { hand: 'none' }).strokes).toMatchObject([
      { color: 'text', lineWidth: 1 }
    ])
    expect(drawNote('down', 0, { hand: 'none' }, true).strokes[0]?.lineWidth).toBe(2)
  })

  it('la nota que suena se aclara a la vez que se enciende su tecla', () => {
    const notes: StageNote[] = [{ midi: 60, hand: 'right', start: 1, end: 2 }]
    const lightened = (keys: StageFrame['keys']) => {
      const { ctx, fills } = recorder()
      drawWaterfall(ctx, SIZE, { direction: 'down', time: 1, notes, keys }, COLORS)
      return bar(fills, 'text') !== undefined
    }
    expect(lightened(new Map([[60, 'right']]))).toBe(true)
    expect(lightened(new Map())).toBe(false)
  })

  it('no dibuja lo que no se ve, y una nota brevísima se ve', () => {
    expect(bar(drawNote('up', 60, {}).fills, 'right')).toBeUndefined()
    expect(bar(drawNote('down', 60, {}).fills, 'right')).toBeUndefined()
    expect(bar(drawNote('down', 0, { end: 1.001 }).fills, 'right')?.height).toBe(3)
  })
})

describe('teclado (SONA-67)', () => {
  it('ilumina las teclas que suenan con su color y su marca en tinta', () => {
    const { ctx, fills, lines } = recorder()
    drawKeyboard(ctx, SIZE, new Map([[60, 'right']]), COLORS)
    const { x, height } = KEYS_BY_MIDI.get(60)!
    expect(bar(fills, 'right')).toMatchObject({ x: x + 1, y: 0 })
    expect(fills).toContainEqual(
      expect.objectContaining({ color: 'black', x: x + 1, y: height * 0.8 })
    )
    expect(lines).not.toHaveBeenCalled()

    drawKeyboard(ctx, SIZE, new Map([[61, 'left']]), COLORS)
    expect(bar(fills, 'left')).toBeDefined()
    expect(lines).toHaveBeenCalled()
  })
})
