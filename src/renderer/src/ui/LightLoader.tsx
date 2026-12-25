import { clsx } from 'clsx'
import type { CSSProperties } from 'react'

/**
 * Formas del indicador de carga con luz (SONA-51):
 * - `wave` (ola de halos): esperas que ocupan la pantalla o una zona grande.
 * - `wheel` (rueda de halos): cajas pequeñas, como una sección de la ficha.
 * - `ring` (anillo): el guardado de la partitura, en pequeño (SONA-61).
 * - `line` (línea): guardada para usarla más adelante.
 */
export type LightLoaderVariant = 'wave' | 'wheel' | 'ring' | 'line'

export interface LightLoaderProps {
  variant: LightLoaderVariant
  /** Anillo del tamaño de una línea de texto, sin espera para aparecer. */
  inline?: boolean
  className?: string
}

/** Halos de la cascada mágica, del grave al agudo. */
const DOTS = Array.from(
  { length: 8 },
  (_, index) =>
    ({
      '--loader-index': index,
      '--loader-color': `var(--sona-fx-glow-${index + 1})`
    }) as CSSProperties
)

/**
 * Luz animada para una espera larga. Es decorativa: **siempre va junto a un
 * texto** que dice qué se está haciendo, que es lo que leen los lectores de
 * pantalla y lo único que queda con movimiento reducido o alto contraste. Para
 * una carga corta o un botón basta el texto. Si la luz sustituye al texto a la
 * vista, el texto lleva `light-loader-text`.
 */
export function LightLoader({
  variant,
  inline = false,
  className
}: LightLoaderProps): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      data-loader={variant}
      className={clsx('light-loader', inline && 'light-loader-now', className)}
    >
      <Shape variant={variant} inline={inline} />
    </div>
  )
}

function Shape({
  variant,
  inline
}: {
  variant: LightLoaderVariant
  inline: boolean
}): React.JSX.Element {
  switch (variant) {
    case 'wave':
      return (
        <div className="flex w-fit gap-3 px-3 pt-6 pb-3">
          {DOTS.map((style, index) => (
            <span
              key={index}
              className="block size-3.5 light-loader-wave-dot light-loader-dot"
              style={style}
            />
          ))}
        </div>
      )
    case 'wheel':
      return (
        <div className="relative size-12">
          {DOTS.map((style, index) => (
            <span key={index} className="light-loader-wheel-dot light-loader-dot" style={style} />
          ))}
        </div>
      )
    case 'ring':
      return (
        <div
          className={clsx(
            'relative light-loader-ring',
            inline ? 'size-5 [--loader-hole:74%]' : 'm-1 size-10'
          )}
        >
          <span className="absolute inset-0 light-loader-ring-trail" />
          <span className="absolute inset-0 light-loader-ring-halo">
            <span className="block size-full light-loader-ring-trail" />
          </span>
        </div>
      )
    case 'line':
      return (
        <div className="relative my-3 h-1 w-full rounded-full bg-surface-sunken">
          <span className="absolute top-0 h-1 w-2/5 light-loader-line" />
        </div>
      )
  }
}
