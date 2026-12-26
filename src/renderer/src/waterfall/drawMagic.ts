import { keyColor } from '../piano/keyColor'
import type { StageColors } from '../theme/colors'
import type { Size, WaterfallEffects } from './draw'
import { isAlive, type Magic, type Plume } from './magic'
import { KEYBOARD, KEYS_BY_MIDI, waterfallSpeed, type StageFrame } from './stage'
import { columnBend, strandAt } from './strands'

/**
 * Dibuja la cascada mágica alrededor de las barras (SONA-81). Los resplandores
 * son imágenes pintadas una vez por tecla: nada de `shadowBlur` (ADR 0014 D13).
 */

const SPRITE = 64
const HALO_ALPHA = 0.9
/** Con muchas teclas a la vez, la luz se reparte: el fondo no se enciende entero. */
const MAX_TOTAL_LIGHT = 8
const SMOKE_ALPHA = 0.42
const GLOW_ALPHA = 0.55
/** Solo las últimas barras llevan resplandor y estela. */
const MAX_GLOWING_BARS = 60
const TRAIL_LENGTH = 48
const TRAIL_ALPHA = 0.45
/** Hebras de cada tecla y de todas juntas: con muchas teclas, menos por tecla. */
const STRANDS = 9
const MAX_STRANDS = 84
const CURVE_POINTS = 14
/** Con más teclas, la columna no se distingue y cuesta. */
const MAX_COLUMNS = 36
const COLUMN_WIDTHS = [44, 32, 21, 12]
const COLUMN_ALPHA = 0.085
/** Alto de cascada para el que están pensadas las medidas. */
const BASE_HEIGHT = 260
/** La luz que cae sobre las teclas de alrededor. */
const SPILL_ALPHA = 0.5

type Sprite = OffscreenCanvas

const faded = (color: string, alpha: number): string =>
  `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)`

/** Opacidad del resplandor, del centro al borde. */
const GLOW_STOPS = [
  [0, 1],
  [0.35, 0.5],
  [0.7, 0.13],
  [1, 0]
] as const

/** Resplandor redondo con el núcleo claro: los morados del grave, solos, casi no brillan. */
function paintGlow(color: string, light: string, core: number): Sprite {
  const canvas = new OffscreenCanvas(SPRITE, SPRITE)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const half = SPRITE / 2
  const glow = ctx.createRadialGradient(half, half, 0, half, half, half)
  for (const [offset, alpha] of GLOW_STOPS) glow.addColorStop(offset, faded(color, alpha))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, SPRITE, SPRITE)
  const centre = ctx.createRadialGradient(half, half, 0, half, half, half / 2)
  centre.addColorStop(0, faded(light, core))
  centre.addColorStop(1, faded(light, 0))
  ctx.fillStyle = centre
  ctx.fillRect(0, 0, SPRITE, SPRITE)
  return canvas
}

/** Estela que se apaga hacia abajo. */
function paintTrail(color: string): Sprite {
  const canvas = new OffscreenCanvas(1, SPRITE)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const trail = ctx.createLinearGradient(0, 0, 0, SPRITE)
  trail.addColorStop(0, color)
  trail.addColorStop(1, faded(color, 0))
  ctx.fillStyle = trail
  ctx.fillRect(0, 0, 1, SPRITE)
  return canvas
}

interface Brush {
  readonly color: string
  /** El mismo color, transparente. */
  readonly end: string
  readonly width: number
  readonly alpha: number
}

/** Ya sueltas, solo estas siguen hasta arriba; las demás se apagan al despegarse. */
const PLUME_STRANDS = 3
const PLUME_THINNING = 0.2

/** Una columna de luz. Las alturas van de 0 (la tecla) a 1 (arriba del todo). */
interface Column {
  readonly midi: number
  readonly light: number
  readonly bottom: number
  readonly top: number
  readonly strands: number
  /** Luz (0–1) de las hebras que se apagan antes. */
  readonly extra: number
}

/** Mientras se mantiene la tecla, crece hasta arriba; más alta cuanto más fuerte. */
const heldTop = (growth: number, strength: number): number =>
  (0.75 + strength * 0.4) * (1 - (1 - growth) ** 2)

const plumeFade = ({ age, life }: Plume): number => (1 - age / life) ** 1.3

/** Lo que se reutiliza de cada tecla. */
interface KeyLight {
  readonly glow: Sprite
  readonly trail: Sprite
  /** Color de la hebra, aclarado, y su filo casi blanco. */
  readonly strand: string
  readonly strandEnd: string
  readonly edge: string
  readonly edgeEnd: string
}

export interface MagicPainter {
  readonly effects: (frame: StageFrame) => WaterfallEffects
  /** Hay luz sobre el teclado. */
  readonly lit: () => boolean
  /** La luz que cae sobre el teclado, ya dibujado. */
  readonly spill: (ctx: CanvasRenderingContext2D, size: Size) => void
}

export function createMagicPainter(magic: Magic, colors: StageColors): MagicPainter {
  const lights = new Map<number, KeyLight>()
  let spark: Sprite | null = null
  const { intensity } = colors.fx

  const lightOf = (midi: number): KeyLight => {
    let light = lights.get(midi)
    if (!light) {
      const color = keyColor('none', midi, colors)
      const strand = `color-mix(in oklab, ${color} 62%, ${colors.text})`
      const edge = `color-mix(in oklab, ${color} 22%, ${colors.text})`
      light = {
        glow: paintGlow(color, colors.text, 0.4),
        trail: paintTrail(color),
        strand,
        strandEnd: faded(strand, 0),
        edge,
        edgeEnd: faded(edge, 0)
      }
      lights.set(midi, light)
    }
    return light
  }

  const centreOf = (midi: number, scale: number): number => {
    const key = KEYS_BY_MIDI.get(midi)
    return key ? (key.x + key.width / 2) * scale : 0
  }
  const unitOf = (height: number): number => Math.min(2, Math.max(0.8, height / BASE_HEIGHT))
  const share = (): number => {
    let total = 0
    for (const { level } of magic.halos) total += level
    for (const plume of magic.plumes) if (isAlive(plume)) total += plume.level * plumeFade(plume)
    return Math.min(1, MAX_TOTAL_LIGHT / Math.max(total, 1))
  }

  /**
   * Traza una curva entre las dos alturas de la columna y la pinta con cada pincel.
   * Se deshace hacia la punta.
   */
  const drawCurve = (
    ctx: CanvasRenderingContext2D,
    { width, height }: Size,
    time: number,
    { midi, light, bottom, top: tip }: Column,
    reach: number,
    offset: (height: number) => number,
    brushes: readonly Brush[]
  ): void => {
    // La punta, siempre transparente, no pasa del borde: se desvanece y no se corta.
    const top = Math.min(1, bottom + (tip - bottom) * reach)
    if (top - bottom < 0.01) return
    const unit = unitOf(height)
    const centre = centreOf(midi, width / KEYBOARD.width)
    ctx.beginPath()
    let previousX = 0
    let previousY = 0
    for (let point = 0; point <= CURVE_POINTS; point++) {
      const at = bottom + ((top - bottom) * point) / CURVE_POINTS
      const x = centre + (columnBend(midi, at, time) + offset(at)) * unit
      const y = height - at * height
      if (point === 0) ctx.moveTo(x, y)
      else ctx.quadraticCurveTo(previousX, previousY, (previousX + x) / 2, (previousY + y) / 2)
      previousX = x
      previousY = y
    }
    for (const { color, end, width: lineWidth, alpha } of brushes) {
      const gradient = ctx.createLinearGradient(0, height * (1 - bottom), 0, height * (1 - top))
      // Ya despegada, la base también se deshace.
      gradient.addColorStop(0, bottom > 0 ? end : color)
      gradient.addColorStop(0.35, color)
      gradient.addColorStop(1, end)
      ctx.strokeStyle = gradient
      ctx.lineWidth = lineWidth * unit
      ctx.globalAlpha = Math.min(1, alpha * light * intensity)
      ctx.stroke()
    }
  }

  /** La columna de luz de una tecla: varios trazos anchos y tenues, sin bordes. */
  const drawGlow = (
    ctx: CanvasRenderingContext2D,
    size: Size,
    time: number,
    column: Column
  ): void => {
    const { strand: color, strandEnd: end } = lightOf(column.midi)
    const brushes = COLUMN_WIDTHS.map((width) => ({ color, end, width, alpha: COLUMN_ALPHA }))
    drawCurve(ctx, size, time, column, 1, () => 0, brushes)
  }

  /** Una hebra: un trazo tenue y, encima, un filo casi blanco. */
  const drawStrand = (
    ctx: CanvasRenderingContext2D,
    size: Size,
    time: number,
    column: Column,
    index: number
  ): void => {
    const { reach, width, alpha: own, offset } = strandAt(column.midi, index, time)
    const alpha = index < PLUME_STRANDS ? own : own * column.extra
    const { strand, strandEnd, edge, edgeEnd } = lightOf(column.midi)
    drawCurve(ctx, size, time, column, reach, offset, [
      { color: strand, end: strandEnd, width: 3 + width * 7, alpha: 0.22 * alpha },
      { color: edge, end: edgeEnd, width: 0.6 + width * 1.5, alpha: 0.95 * alpha }
    ])
  }

  /** Las columnas que salen de las teclas pulsadas y las que ya suben solas. */
  const columns = (): Column[] => {
    const dim = share()
    const held = magic.halos.filter(({ growth }) => growth > 0)
    const strands = Math.min(STRANDS, Math.floor(MAX_STRANDS / Math.max(1, held.length)))
    return [
      ...held.map(({ midi, level, growth, strength }) => ({
        midi,
        light: level * dim,
        bottom: 0,
        top: heldTop(growth, strength),
        strands,
        extra: 1
      })),
      ...magic.plumes.filter(isAlive).map((plume) => {
        const progress = plume.age / plume.life
        return {
          midi: plume.midi,
          light: plume.level * plumeFade(plume) * dim,
          // La base arranca más despacio que la punta: la columna se estira al subir.
          bottom: progress ** 1.4 * 1.1,
          top: heldTop(plume.growth, plume.strength) + progress * 1.1,
          strands: progress < PLUME_THINNING ? strands : Math.min(strands, PLUME_STRANDS),
          extra: Math.max(0, 1 - progress / PLUME_THINNING)
        }
      })
    ]
  }

  const drawColumns = (
    ctx: CanvasRenderingContext2D,
    size: Size,
    time: number,
    front: boolean
  ): void => {
    ctx.lineCap = 'round'
    const all = columns()
    for (const column of all) {
      if (!front && all.length <= MAX_COLUMNS) drawGlow(ctx, size, time, column)
      // Una de cada tres pasa por delante de las barras: parece que las rodean.
      for (let index = 0; index < column.strands; index++) {
        if ((index % 3 === 2) === front) drawStrand(ctx, size, time, column, index)
      }
    }
  }

  return {
    lit: () => magic.halos.some(({ level }) => level > 0),

    spill: (ctx, { width, height }) => {
      const scale = width / KEYBOARD.width
      const dim = share()
      for (const { midi, level } of magic.halos) {
        if (level === 0) continue
        const radius = height * (0.45 + level * 0.3) * Math.sqrt(dim)
        ctx.globalAlpha = level * SPILL_ALPHA * dim * intensity
        ctx.drawImage(
          lightOf(midi).glow,
          centreOf(midi, scale) - radius,
          -radius,
          radius * 2,
          radius * 2
        )
      }
      ctx.globalAlpha = 1
    },

    effects: ({ time, notes }) => ({
      behind: (ctx, size) => {
        const { width, height } = size
        const scale = width / KEYBOARD.width
        const speed = waterfallSpeed(height)
        const unit = unitOf(height)
        // La luz se suma, como en la realidad.
        ctx.globalCompositeOperation = 'lighter'

        for (const cloud of magic.smoke) {
          if (!isAlive(cloud)) continue
          const progress = cloud.age / cloud.life
          const radius = (22 + progress * 50) * unit
          const y = cloud.y * unit
          const bend = columnBend(cloud.midi, Math.min(1, y / height), time) * unit
          ctx.globalAlpha =
            // Aparece pronto y se desvanece poco a poco mientras sube.
            Math.min(1, progress * 5) *
            (1 - progress) *
            SMOKE_ALPHA *
            (0.4 + cloud.strength * 0.6) *
            intensity
          // Más alto que ancho: parece una columna y no una bola.
          ctx.drawImage(
            lightOf(cloud.midi).glow,
            centreOf(cloud.midi, scale) + bend + cloud.x * unit - radius,
            height - y - radius * 1.5,
            radius * 2,
            radius * 3
          )
        }

        for (const { midi, start, end } of notes.slice(-MAX_GLOWING_BARS)) {
          const key = KEYS_BY_MIDI.get(midi)
          if (!key) continue
          const top = height - (time - start) * speed
          const bottom = end === null ? height : height - (time - end) * speed
          if (bottom <= 0) continue
          const barWidth = key.width * scale
          const x = key.x * scale
          const { glow, trail } = lightOf(midi)
          ctx.globalAlpha = GLOW_ALPHA * intensity
          ctx.drawImage(
            glow,
            x - barWidth,
            top - barWidth,
            barWidth * 3,
            bottom - top + barWidth * 2
          )
          if (end !== null) {
            ctx.globalAlpha = TRAIL_ALPHA * intensity
            ctx.drawImage(
              trail,
              x + 1,
              bottom,
              barWidth - 2,
              Math.min(TRAIL_LENGTH, height - bottom)
            )
          }
        }

        drawColumns(ctx, size, time, false)

        const dim = share()
        for (const { midi, level } of magic.halos) {
          if (level === 0) continue
          // Con muchas teclas, halos más pequeños: se taparían unos a otros.
          const radius = (36 + level * 44) * unit * Math.sqrt(dim)
          ctx.globalAlpha = level * HALO_ALPHA * dim * intensity
          ctx.drawImage(
            lightOf(midi).glow,
            centreOf(midi, scale) - radius,
            height - radius,
            radius * 2,
            radius * 2
          )
        }
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
      },

      front: (ctx, size) => {
        const { width, height } = size
        const scale = width / KEYBOARD.width
        const unit = unitOf(height)
        ctx.globalCompositeOperation = 'lighter'
        drawColumns(ctx, size, time, true)
        ctx.lineCap = 'round'
        ctx.strokeStyle = colors.text
        for (const particle of magic.sparks) {
          if (!isAlive(particle)) continue
          spark ??= paintGlow(colors.fx.spark, colors.text, 0.4)
          const y = particle.y * unit
          const bend = columnBend(particle.midi, Math.min(1, y / height), time) * unit
          const x = centreOf(particle.midi, scale) + bend + particle.x * unit
          const alpha = (1 - (particle.age / particle.life) ** 2) * intensity
          // Una mota clara, un poco alargada hacia donde vuela, con su resplandor.
          const radius = (2.5 + particle.strength * 2.5) * unit
          ctx.globalAlpha = alpha * 0.4
          ctx.drawImage(spark, x - radius, height - y - radius, radius * 2, radius * 2)
          const reachX = particle.vx * 0.008 * unit
          const reachY = particle.vy * 0.008 * unit
          ctx.globalAlpha = alpha
          ctx.lineWidth = (0.8 + particle.strength * 0.7) * unit
          ctx.beginPath()
          ctx.moveTo(x + reachX, height - y - reachY)
          ctx.lineTo(x - reachX, height - y + reachY)
          ctx.stroke()
        }
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
      }
    })
  }
}
