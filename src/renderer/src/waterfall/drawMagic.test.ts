import { beforeEach, expect, it, vi } from 'vitest'
import type { StageColors } from '../theme/colors'
import { createMagicPainter } from './drawMagic'
import { createMagic } from './magic'
import { KEYBOARD, KEYS_BY_MIDI, type StageFrame } from './stage'

const COLORS = {
  text: 'text',
  handNone: 'none',
  fx: { glows: ['low', 'high'], spark: 'spark', intensity: 1 }
} as unknown as StageColors
const SIZE = { width: KEYBOARD.width, height: 400 }

beforeEach(() => {
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      stops: string[] = []
      getContext() {
        const gradient = { addColorStop: (_: number, color: string) => this.stops.push(color) }
        return {
          createRadialGradient: () => gradient,
          createLinearGradient: () => gradient,
          fillRect: vi.fn()
        }
      }
    }
  )
})

/** Contexto que apunta cada imagen con su opacidad. */
function recorder() {
  const images: { color: string; alpha: number; x: number; y: number; width: number }[] = []
  const strokes: number[] = []
  const gradients: { from: number; to: number }[] = []
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    createLinearGradient: (_x0: number, from: number, _x1: number, to: number) => {
      gradients.push({ from, to })
      return { addColorStop: vi.fn() }
    },
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: () => strokes.push(ctx.globalAlpha),
    drawImage: (sprite: { stops: string[] }, x: number, y: number, width: number) =>
      images.push({ color: sprite.stops[0]!, alpha: ctx.globalAlpha, x, y, width })
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, images, strokes, gradients }
}

function play(midis: readonly number[], intensity = 1) {
  const magic = createMagic(() => 0.5)
  const colors = { ...COLORS, fx: { ...COLORS.fx, intensity } }
  const painter = createMagicPainter(magic, colors)
  const frameAt = (time: number): StageFrame => ({
    direction: 'up',
    time,
    notes: midis.map((midi) => ({ midi, hand: 'none', start: 0.01, end: null, velocity: 127 })),
    keys: new Map(midis.map((midi) => [midi, 'none']))
  })
  for (let time = 0; time < 0.18; time += 0.02) magic.step(frameAt(time))
  const behind = recorder()
  const front = recorder()
  const effects = painter.effects(frameAt(0.18))
  effects.behind(behind.ctx, SIZE)
  effects.front(front.ctx, SIZE)
  const keys = recorder()
  painter.spill(keys.ctx, { width: SIZE.width, height: 80 })
  return { behind, front, keys }
}

it('el halo sale de su tecla, con el color de su altura, y las chispas van delante', () => {
  const { behind, front } = play([21])
  const key = KEYS_BY_MIDI.get(21)!
  const halo = behind.images.at(-1)!
  expect(halo.color).toContain('low')
  expect(halo.x + halo.width / 2).toBeCloseTo(key.x + key.width / 2)
  expect(halo.y + halo.width / 2).toBeCloseTo(SIZE.height)
  expect(front.images.length).toBeGreaterThan(0)
  expect(front.images.every(({ color }) => color.includes('spark'))).toBe(true)
})

it('con muchas teclas a la vez, la luz se reparte', () => {
  const chord = play(KEYBOARD.keys.map(({ midi }) => midi)).behind.images.slice(-88)
  const one = play([60]).behind.images.at(-1)!
  const total = chord.reduce((sum, { alpha }) => sum + alpha, 0)
  expect(total).toBeLessThanOrEqual(one.alpha * 8 + 0.01)
})

it('las hebras salen por detrás y por delante de las barras, con un máximo entre todas', () => {
  const { behind, front } = play([60])
  expect(behind.strokes.length).toBeGreaterThan(front.strokes.length - front.images.length)
  expect(front.strokes.length).toBeGreaterThan(front.images.length)
  const all = play(KEYBOARD.keys.map(({ midi }) => midi))
  // Dos trazos por hebra; los demás de delante son de las chispas.
  const strands =
    (all.behind.strokes.length + all.front.strokes.length - all.front.images.length) / 2
  expect(strands).toBeLessThanOrEqual(88)
})

it('al soltar, la columna sube y se apaga sin cortarse en el borde de arriba', () => {
  const magic = createMagic(() => 0.5)
  const painter = createMagicPainter(magic, COLORS)
  const note = { midi: 60, hand: 'none', start: 0.01, velocity: 127 } as const
  const at = (time: number): StageFrame => ({
    direction: 'up',
    time,
    notes: [{ ...note, end: time < 1 ? null : 1 }],
    keys: new Map(time < 1 ? [[60, 'none']] : [])
  })
  const seen: { base: number; light: number }[] = []
  for (let index = 0; index <= 180; index++) {
    const time = index / 60
    magic.step(at(time))
    if (![75, 105, 135, 165].includes(index)) continue
    const { ctx, gradients, strokes } = recorder()
    painter.effects(at(time)).behind(ctx, SIZE)
    expect(gradients.every(({ to }) => to >= 0)).toBe(true)
    seen.push({ base: gradients[0]!.from, light: strokes[0]! })
  }
  expect(seen).toHaveLength(4)
  for (const [index, { base, light }] of seen.slice(1).entries()) {
    expect(base).toBeLessThan(seen[index]!.base)
    expect(light).toBeLessThan(seen[index]!.light)
  }
})

it('la luz también cae sobre el teclado, junto a su tecla', () => {
  const key = KEYS_BY_MIDI.get(21)!
  const [spill] = play([21]).keys.images
  expect(spill!.x + spill!.width / 2).toBeCloseTo(key.x + key.width / 2)
})

it('respeta la intensidad del tema y deja el lienzo como estaba', () => {
  const { behind, front, keys } = play([60], 0)
  const all = [behind, front, keys]
  expect(all.flatMap(({ images }) => images).every(({ alpha }) => alpha === 0)).toBe(true)
  expect(all.flatMap(({ strokes }) => strokes).every((alpha) => alpha === 0)).toBe(true)
  expect(behind.ctx).toMatchObject({ globalAlpha: 1, globalCompositeOperation: 'source-over' })
  expect(front.ctx).toMatchObject({ globalAlpha: 1, globalCompositeOperation: 'source-over' })
})
