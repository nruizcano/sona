import type { KeyHand } from '../piano/keyColor'
import type { StageColors } from '../theme/colors'
import { drawKeyboard, drawWaterfall, type Size } from './draw'
import { createMagicPainter } from './drawMagic'
import { createMagic } from './magic'
import { createPace } from './pace'
import type { StageScene } from './stage'

export interface StageRendererOptions {
  /** `null` sin animación: solo se dibuja el teclado. */
  waterfall: HTMLCanvasElement | null
  keyboard: HTMLCanvasElement
  scene: StageScene
  colors: StageColors
  /** Alto contraste: trazos más gruesos. */
  bold: boolean
  /** Cascada mágica. `onSlow`: el equipo no llega y conviene pasar a la simple. */
  magic?: { readonly onSlow: () => void } | null
  /** Lo que ha tardado en dibujar cada fotograma, en ms (página de muestra). */
  onDraw?: (milliseconds: number) => void
}

export interface StageRenderer {
  /** Algo ha cambiado: se dibuja en el próximo fotograma. */
  readonly invalidate: () => void
  readonly dispose: () => void
}

/** Ajusta el lienzo a su tamaño en pantalla. `null` si no se ve. */
function prepare(
  canvas: HTMLCanvasElement
): { ctx: CanvasRenderingContext2D; size: Size; resized: boolean } | null {
  const { clientWidth: width, clientHeight: height } = canvas
  const ctx = width > 0 && height > 0 ? canvas.getContext('2d') : null
  if (!ctx) return null
  const ratio = window.devicePixelRatio
  const pixelWidth = Math.round(width * ratio)
  const pixelHeight = Math.round(height * ratio)
  const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight
  if (resized) {
    // Cambiar el tamaño borra el lienzo y su estado.
    canvas.width = pixelWidth
    canvas.height = pixelHeight
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  return { ctx, size: { width, height }, resized }
}

function sameKeys(a: ReadonlyMap<number, KeyHand>, b: ReadonlyMap<number, KeyHand>): boolean {
  return a === b || (a.size === b.size && [...a].every(([midi, hand]) => b.get(midi) === hand))
}

/**
 * Dibuja la cascada y el teclado con un solo bucle, fuera de React (ADR 0003
 * D4). El bucle solo corre mientras algo se mueve.
 */
export function createStageRenderer({
  waterfall,
  keyboard,
  scene,
  colors,
  bold,
  magic: magicOptions,
  onDraw
}: StageRendererOptions): StageRenderer {
  let request = 0
  let drawnKeys: ReadonlyMap<number, KeyHand> | null = null
  const magic = magicOptions && waterfall ? createMagic() : null
  const painter = magic && createMagicPainter(magic, colors)
  const pace = createPace()
  let spilled = false

  const draw = (): void => {
    request = 0
    // No sirve la hora del fotograma: una nota puede haber llegado después.
    const started = performance.now()
    const now = started / 1000
    const frame = scene.frame(now)

    const fall = waterfall && prepare(waterfall)
    magic?.step(frame)
    if (fall) drawWaterfall(fall.ctx, fall.size, frame, colors, bold, painter?.effects(frame))

    const piano = prepare(keyboard)
    // La luz de la mágica también cae sobre las teclas; al apagarse, se limpia.
    const spills = painter?.lit() ?? false
    if (
      piano &&
      (spills || spilled || piano.resized || !drawnKeys || !sameKeys(drawnKeys, frame.keys))
    ) {
      drawKeyboard(piano.ctx, piano.size, frame.keys, colors)
      if (spills) painter?.spill(piano.ctx, piano.size)
      drawnKeys = frame.keys
      spilled = spills
    }
    onDraw?.(performance.now() - started)
    if ((fall || piano) && (scene.moving(now) || magic?.active())) invalidate()
    if (magic && magicOptions) {
      const state = pace(now)
      magic.setReduced(state !== 'ok')
      if (state === 'stop') magicOptions.onSlow()
    }
  }

  const invalidate = (): void => {
    if (request === 0) request = requestAnimationFrame(draw)
  }

  // También avisa al volver a mostrarse (modo Editar) y al montar.
  const observer = new ResizeObserver(invalidate)
  observer.observe(keyboard)
  if (waterfall) observer.observe(waterfall)
  // Mover la ventana a una pantalla con otra escala no cambia el tamaño CSS.
  window.addEventListener('resize', invalidate)
  invalidate()

  return {
    invalidate,
    dispose: () => {
      observer.disconnect()
      window.removeEventListener('resize', invalidate)
      cancelAnimationFrame(request)
    }
  }
}
