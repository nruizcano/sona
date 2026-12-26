import { beforeEach, expect, it, vi } from 'vitest'
import type { StageColors } from '../theme/colors'
import { drawKeyboard, drawWaterfall } from './draw'
import type { StageFrame } from './stage'
import { createStageRenderer } from './stageRenderer'

vi.mock('./draw', () => ({ drawKeyboard: vi.fn(), drawWaterfall: vi.fn() }))

const COLORS = {} as StageColors
let frames: Map<number, () => void>
let resize: () => void

beforeEach(() => {
  vi.mocked(drawKeyboard).mockClear()
  vi.mocked(drawWaterfall).mockClear()
  frames = new Map()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set(++id, callback)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (request: number) => frames.delete(request))
  vi.stubGlobal('devicePixelRatio', 2)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe(): void {}
      disconnect(): void {}
    }
  )
})

function nextFrame(): void {
  const pending = [...frames.values()]
  frames.clear()
  for (const callback of pending) callback()
}

function canvas(width: number, height: number) {
  const size = { width, height }
  const element = document.createElement('canvas')
  Object.defineProperty(element, 'clientWidth', { get: () => size.width })
  Object.defineProperty(element, 'clientHeight', { get: () => size.height })
  element.getContext = vi.fn(() => ({ setTransform: vi.fn() })) as never
  return { element, size }
}

function setup() {
  const waterfall = canvas(800, 200)
  const keyboard = canvas(800, 80)
  const state = { moving: false, keys: new Map() as StageFrame['keys'] }
  const renderer = createStageRenderer({
    waterfall: waterfall.element,
    keyboard: keyboard.element,
    scene: {
      frame: (time) => ({ direction: 'up', time, notes: [], keys: state.keys }),
      moving: () => state.moving
    },
    colors: COLORS,
    bold: false
  })
  return { waterfall, keyboard, state, renderer }
}

it('ajusta el lienzo a la pantalla y se para si no se mueve nada', () => {
  const { waterfall, renderer, state } = setup()
  nextFrame()
  expect(waterfall.element).toMatchObject({ width: 1600, height: 400 })
  expect(drawWaterfall).toHaveBeenCalledTimes(1)
  expect(frames.size).toBe(0)

  state.moving = true
  renderer.invalidate()
  renderer.invalidate()
  expect(frames.size).toBe(1)
  nextFrame()
  expect(frames.size).toBe(1)
  renderer.dispose()
  expect(frames.size).toBe(0)
})

it('el teclado solo se dibuja otra vez si cambian sus teclas', () => {
  const { renderer, state } = setup()
  nextFrame()
  renderer.invalidate()
  nextFrame()
  expect(drawKeyboard).toHaveBeenCalledTimes(1)
  state.keys = new Map([[60, 'none']])
  renderer.invalidate()
  nextFrame()
  expect(drawKeyboard).toHaveBeenCalledTimes(2)
})

it('oculto no dibuja ni gasta, y vuelve al mostrarse', () => {
  const { waterfall, keyboard, state } = setup()
  state.moving = true
  const { width } = keyboard.size
  waterfall.size.width = keyboard.size.width = 0
  nextFrame()
  expect(drawWaterfall).not.toHaveBeenCalled()
  expect(frames.size).toBe(0)
  waterfall.size.width = keyboard.size.width = width
  resize()
  nextFrame()
  expect(drawWaterfall).toHaveBeenCalledTimes(1)
})
