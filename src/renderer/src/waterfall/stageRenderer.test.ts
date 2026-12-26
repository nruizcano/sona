import { beforeEach, expect, it, vi } from 'vitest'
import type { StageColors } from '../theme/colors'
import { drawKeyboard, drawWaterfall } from './draw'
import type { StageFrame } from './stage'
import { createStageRenderer } from './stageRenderer'

vi.mock('./draw', () => ({ drawKeyboard: vi.fn(), drawWaterfall: vi.fn() }))

const COLORS = { fx: { glows: [], spark: '', intensity: 1 } } as unknown as StageColors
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
    'OffscreenCanvas',
    class {
      getContext(): null {
        return null
      }
    }
  )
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
  element.getContext = vi.fn(() => ({ setTransform: vi.fn(), drawImage: vi.fn() })) as never
  return { element, size }
}

function setup(magic: { onSlow: () => void } | null = null) {
  const waterfall = canvas(800, 200)
  const keyboard = canvas(800, 80)
  const state = {
    moving: false,
    keys: new Map() as StageFrame['keys'],
    notes: [] as StageFrame['notes']
  }
  const renderer = createStageRenderer({
    waterfall: waterfall.element,
    keyboard: keyboard.element,
    scene: {
      frame: (time) => ({ direction: 'up', time, notes: state.notes, keys: state.keys }),
      moving: () => state.moving
    },
    colors: COLORS,
    bold: false,
    magic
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

it('la mágica añade su decoración, y avisa si el equipo no llega', () => {
  const onSlow = vi.fn()
  const clock = vi.spyOn(performance, 'now')
  const run = (from: number, seconds: number, fps: number): void => {
    for (let index = 0; index <= seconds * fps; index++) {
      clock.mockReturnValue((from + index / fps) * 1000)
      nextFrame()
    }
  }
  const { state } = setup({ onSlow })
  state.moving = true
  run(1, 3, 60)
  expect(vi.mocked(drawWaterfall).mock.lastCall![5]).toBeDefined()
  expect(onSlow).not.toHaveBeenCalled()
  run(10, 3, 30)
  expect(onSlow).toHaveBeenCalled()
  clock.mockRestore()
})

it('la luz cae sobre el teclado y, al apagarse, se limpia', () => {
  const clock = vi.spyOn(performance, 'now')
  const { state } = setup({ onSlow: vi.fn() })
  state.moving = true
  let time = 1
  const step = (): void => {
    clock.mockReturnValue((time += 1 / 60) * 1000)
    vi.mocked(drawKeyboard).mockClear()
    nextFrame()
  }
  step()
  step()
  expect(drawKeyboard).not.toHaveBeenCalled()
  state.keys = new Map([[60, 'none']])
  state.notes = [{ midi: 60, hand: 'none', start: 1.05, end: null, velocity: 100 }]
  for (let index = 0; index < 5; index++) step()
  expect(drawKeyboard).toHaveBeenCalledTimes(1)
  state.keys = new Map()
  for (let index = 0; index < 90; index++) step()
  expect(drawKeyboard).not.toHaveBeenCalled()
  clock.mockRestore()
})

it('la simple va sin decoración', () => {
  setup()
  nextFrame()
  expect(vi.mocked(drawWaterfall).mock.lastCall![5]).toBeUndefined()
})
