import { clsx } from 'clsx'
import { useId } from 'react'
import type { Hand } from '@shared/music/format'
import type { StageColors } from '../theme/colors'
import { layoutKeyboard, PIANO_HIGHEST, PIANO_LOWEST, type KeyGeometry } from './keyboardLayout'

/** Mano de una tecla activa; `none` si aún no tiene mano (p. ej. lo que se toca en Ajustes). */
export type KeyHand = Hand | 'none'

/** Rótulo bajo una tecla (p. ej. "Do4" en el do central). */
export interface KeyboardLabel {
  readonly note: number
  readonly text: string
}

export interface PianoKeyboardProps {
  /** Colores del escenario ya resueltos (`useThemeColors().stage`, ADR 0014 D4 y U2). */
  colors: StageColors
  /** Teclas activas (que suenan) y la mano de cada una. */
  active: ReadonlyMap<number, KeyHand>
  /** Nombre accesible fijo del teclado (ADR 0014 D4: no se anuncia nota a nota). */
  label: string
  low?: number
  high?: number
  /** Rótulos bajo el teclado; escalan con el tamaño de texto porque son HTML. */
  labels?: readonly KeyboardLabel[]
  className?: string
}

/** Proporción de la marca inferior de la tecla pulsada (U4: alrededor del 20 %). */
const MARK_RATIO = 0.2
/** Banda de separación entre el relleno y la marca, del color base de la tecla (U4). */
const BAND = 2

/**
 * Teclado de piano en SVG que escala al ancho disponible (todo el rango a la
 * vista, sin *scroll*). Va dentro de un `Stage` (escenario oscuro, U2) y solo
 * usa `StageColors`, así que no puede usar el acento ni otros colores de la
 * interfaz (U6).
 *
 * Tecla activa (ADR 0014 D4 y U4): se rellena con el color de su mano y lleva
 * una marca inferior en tinta (`key-black` en la blanca, `key-white` en la
 * negra), sólida para la MD y sin mano, rayada para la MI. No hay animaciones:
 * se enciende y se apaga al instante, también sin "Reducir animaciones".
 *
 * Es `role="img"` con un nombre fijo; quien lo use da el resumen accesible de
 * lo que pasa (p. ej. una región `aria-live` con la última nota).
 *
 * Para dibujar a 60 fps con la cascada (P4), la ADR 0003 prevé Canvas 2D; esta
 * versión sirve donde las teclas cambian al ritmo de React (Ajustes, muestras).
 */
export function PianoKeyboard({
  colors,
  active,
  label,
  low = PIANO_LOWEST,
  high = PIANO_HIGHEST,
  labels = [],
  className
}: PianoKeyboardProps): React.JSX.Element {
  const layout = layoutKeyboard(low, high)
  const patternBase = `piano-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const hatchOnWhite = `${patternBase}-hatch-white`
  const hatchOnBlack = `${patternBase}-hatch-black`

  const handColor = (hand: KeyHand): string =>
    hand === 'right' ? colors.handRight : hand === 'left' ? colors.handLeft : colors.handNone

  const renderKey = (key: KeyGeometry): React.JSX.Element => {
    const hand = active.get(key.midi)
    const base = key.black ? colors.keyBlack : colors.keyWhite
    const ink = key.black ? colors.keyWhite : colors.keyBlack
    const markHeight = key.height * MARK_RATIO
    const markY = key.height - markHeight
    const hatch = key.black ? hatchOnBlack : hatchOnWhite
    return (
      <g key={key.midi} data-note={key.midi} data-active={hand ? hand : undefined}>
        <rect
          x={key.x}
          y={0}
          width={key.width}
          height={key.height}
          fill={base}
          stroke={colors.keyBorder}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        {hand && (
          <>
            <rect
              x={key.x + 1}
              y={0}
              width={key.width - 2}
              height={markY - BAND}
              fill={handColor(hand)}
            />
            <rect
              x={key.x + 1}
              y={markY}
              width={key.width - 2}
              height={markHeight - 1}
              fill={hand === 'left' ? `url(#${hatch})` : ink}
            />
          </>
        )}
      </g>
    )
  }

  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        preserveAspectRatio="xMidYMin meet"
        className="block h-auto w-full"
      >
        <defs>
          {[
            { id: hatchOnWhite, ink: colors.keyBlack },
            { id: hatchOnBlack, ink: colors.keyWhite }
          ].map(({ id, ink }) => (
            <pattern
              key={id}
              id={id}
              width={5}
              height={5}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={2.5} height={5} fill={ink} />
            </pattern>
          ))}
        </defs>
        {layout.keys.map(renderKey)}
      </svg>
      {labels.length > 0 && (
        // Rótulos decorativos: el nombre del teclado y su resumen ya lo dicen. Los
        // rótulos van fuera del flujo: la fila mide una línea (`min-h-lh`) para que
        // no pisen lo de debajo con el interlineado amplio (SONA-44).
        <div aria-hidden="true" className="relative min-h-lh text-sm">
          {labels.map(({ note, text }) => {
            const key = layout.keys.find((k) => k.midi === note)
            if (!key) return null
            const centre = ((key.x + key.width / 2) / layout.width) * 100
            return (
              <span
                key={note}
                className="absolute top-0 -translate-x-1/2 music-text whitespace-nowrap"
                style={{ left: `${centre}%` }}
              >
                {text}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
