import { keyColor, type KeyHand } from '../piano/keyColor'
import type { KeyGeometry } from '../piano/keyboardLayout'
import type { StageColors } from '../theme/colors'
import { KEYBOARD, KEYS_BY_MIDI, waterfallSpeed, type StageFrame } from './stage'

/** Tamaño del dibujo, en píxeles CSS. */
export interface Size {
  readonly width: number
  readonly height: number
}

/** Decoración de la cascada mágica: por detrás y por delante de las barras. */
export interface WaterfallEffects {
  readonly behind: (ctx: CanvasRenderingContext2D, size: Size) => void
  readonly front: (ctx: CanvasRenderingContext2D, size: Size) => void
}

/** Medidas del relleno de cada mano (`docs/musica/colores-musicales.md` §1.3). */
const HATCHING = { outline: 2, width: 3, step: 8 }
/** En alto contraste, más gruesos (§1.4). */
const BOLD_HATCHING = { outline: 3, width: 4, step: 10 }
/** Borde claro de las notas sin mano. */
const EDGE = { width: 1, alpha: 0.6 }
const BOLD_EDGE = { width: 2, alpha: 1 }
const STRIPE_BASE_ALPHA = 0.35
/** Una nota brevísima también se ve. */
const MIN_BAR = 3
const RADIUS = 3
/** Lo que se aclara la barra de una nota que suena (§3). */
const SOUNDING_ALPHA = 0.3
/** Proporción de la marca inferior de la tecla pulsada (ADR 0014 U4). */
const MARK_RATIO = 0.2

/**
 * Rayas a 45° dentro de un rectángulo. `anchor` es la altura a la que van
 * pegadas: se mueven con la nota en lugar de resbalar por ella. Cada raya se
 * calcula ya cortada: `clip()` en cada barra era lo más lento del dibujo.
 */
function stripes(
  ctx: CanvasRenderingContext2D,
  { x, y, width, height, anchor }: Size & { x: number; y: number; anchor: number },
  lineWidth: number,
  step: number
): void {
  const bottom = y + height
  ctx.beginPath()
  const first = anchor + Math.ceil((y - anchor) / step) * step
  for (let at = first; at < bottom + width; at += step) {
    // La raya sube desde (x, at) hasta (x + width, at - width).
    const from = Math.max(0, at - bottom)
    const to = Math.min(width, at - y)
    ctx.moveTo(x + from, at - from)
    ctx.lineTo(x + to, at - to)
  }
  ctx.lineWidth = lineWidth
  ctx.stroke()
}

/** Cascada simple: una barra por nota, con el color y el relleno de su mano. */
export function drawWaterfall(
  ctx: CanvasRenderingContext2D,
  { width, height }: Size,
  { direction, time, notes, keys }: StageFrame,
  colors: StageColors,
  bold = false,
  effects?: WaterfallEffects
): void {
  const { outline, width: stripeWidth, step } = bold ? BOLD_HATCHING : HATCHING
  ctx.globalAlpha = 1
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, width, height)

  const scale = width / KEYBOARD.width
  // Una línea fina en cada do, para situarse.
  ctx.fillStyle = colors.grid
  for (const key of KEYBOARD.keys) {
    if (key.midi % 12 === 0) ctx.fillRect(Math.round(key.x * scale), 0, 1, height)
  }

  effects?.behind(ctx, { width, height })

  const speed = waterfallSpeed(height)
  const yOf = (seconds: number): number =>
    direction === 'up' ? height - (time - seconds) * speed : height - (seconds - time) * speed

  // Las de teclas negras van encima, como las teclas.
  for (const black of [false, true]) {
    for (const { midi, hand, start, end } of notes) {
      const key = KEYS_BY_MIDI.get(midi)
      if (!key || key.black !== black) continue
      const startY = yOf(start)
      const endY = yOf(end ?? time)
      let top = Math.min(startY, endY)
      let bottom = Math.max(startY, endY)
      if (bottom - top < MIN_BAR) top = bottom - MIN_BAR
      if (bottom <= 0 || top >= height) continue
      // Se recorta a lo visible, dejando fuera el borde de lo que sigue.
      top = Math.max(top, -RADIUS - outline)
      bottom = Math.min(bottom, height + RADIUS + outline)

      const x = key.x * scale + 1
      const bar = { x, y: top, width: key.width * scale - 2, height: bottom - top }
      const color = keyColor(hand, midi, colors)
      const path = (): void => {
        ctx.beginPath()
        ctx.roundRect(bar.x, bar.y, bar.width, bar.height, RADIUS)
      }
      path()
      if (hand === 'left') {
        // Fondo opaco: tapa la barra de la tecla blanca de al lado.
        ctx.fillStyle = colors.bg
        ctx.fill()
        ctx.fillStyle = color
        ctx.globalAlpha = STRIPE_BASE_ALPHA
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.strokeStyle = color
        // Un poco hacia dentro: el contorno tapa las puntas de las rayas.
        const inner = {
          x: bar.x + outline,
          y: bar.y + outline,
          width: Math.max(0, bar.width - outline * 2),
          height: Math.max(0, bar.height - outline * 2)
        }
        stripes(ctx, { ...inner, anchor: startY }, stripeWidth, step)
        ctx.lineWidth = outline
        ctx.beginPath()
        ctx.roundRect(
          bar.x + outline / 2,
          bar.y + outline / 2,
          Math.max(0, bar.width - outline),
          Math.max(0, bar.height - outline),
          RADIUS
        )
        ctx.stroke()
      } else {
        ctx.fillStyle = color
        ctx.fill()
      }
      if (hand === 'none') {
        // Los morados del grave casi no se ven sobre el negro: los separa un borde claro.
        const edge = bold ? BOLD_EDGE : EDGE
        ctx.beginPath()
        ctx.roundRect(
          bar.x + edge.width / 2,
          bar.y + edge.width / 2,
          Math.max(0, bar.width - edge.width),
          Math.max(0, bar.height - edge.width),
          RADIUS
        )
        ctx.globalAlpha = edge.alpha
        ctx.strokeStyle = colors.text
        ctx.lineWidth = edge.width
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      // Aclarada y con su tecla encendida, siempre a la vez (en pausa, ninguna).
      if (keys.has(midi) && start <= time && (end === null || time < end)) {
        path()
        ctx.globalAlpha = SOUNDING_ALPHA
        ctx.fillStyle = colors.text
        ctx.fill()
        ctx.globalAlpha = 1
      }
    }
  }
  effects?.front(ctx, { width, height })
}

function drawKey(
  ctx: CanvasRenderingContext2D,
  key: KeyGeometry,
  scale: number,
  hand: KeyHand | undefined,
  colors: StageColors
): void {
  const x = key.x * scale
  const width = key.width * scale
  const height = key.height * scale
  ctx.fillStyle = key.black ? colors.keyBlack : colors.keyWhite
  ctx.fillRect(x, 0, width, height)
  if (hand) {
    const markHeight = height * MARK_RATIO
    const markY = height - markHeight
    ctx.fillStyle = keyColor(hand, key.midi, colors)
    // Queda una banda del color de la tecla entre el relleno y la marca.
    ctx.fillRect(x + 1, 0, width - 2, markY - 1)
    const ink = key.black ? colors.keyWhite : colors.keyBlack
    if (hand === 'left') {
      ctx.strokeStyle = ink
      stripes(
        ctx,
        { x: x + 1, y: markY, width: width - 2, height: markHeight, anchor: markY },
        2,
        5
      )
    } else {
      ctx.fillStyle = ink
      ctx.fillRect(x + 1, markY, width - 2, markHeight)
    }
  }
  ctx.strokeStyle = colors.keyBorder
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, 0.5, width - 1, height - 1)
}

/** El teclado de 88 teclas, con las que suenan iluminadas. Mismo aspecto que `PianoKeyboard`. */
export function drawKeyboard(
  ctx: CanvasRenderingContext2D,
  { width }: Size,
  keys: ReadonlyMap<number, KeyHand>,
  colors: StageColors
): void {
  const scale = width / KEYBOARD.width
  // Las negras van las últimas: se dibujan encima.
  for (const key of KEYBOARD.keys) drawKey(ctx, key, scale, keys.get(key.midi), colors)
}
