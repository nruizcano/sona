import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useMusicFormatter } from '../i18n/useMusicFormatter'

export interface StageProps {
  children?: ReactNode
  className?: string
}

/**
 * Escenario (ADR 0014 U2): la zona oscura de la cascada y el teclado, que no
 * sigue el tema. El contenedor lleva `color-scheme: dark`, así que el HTML de
 * dentro (leyenda, un control superpuesto) resuelve los tokens del tema oscuro,
 * incluido `focus-ring`.
 *
 * Dentro del escenario solo se usan los tokens de escenario (U6): nada de
 * acento, selección, info, procedencia ni `note-active`. En el Canvas lo
 * garantiza el tipo `StageColors`; en este HTML, la revisión del código.
 */
export function Stage({ children, className }: StageProps): React.JSX.Element {
  return (
    <div className={clsx('relative bg-stage-bg text-stage-text scheme-dark', className)}>
      {children}
    </div>
  )
}

/** Cuadrado relleno (MD, relleno sólido) y cuadrado rayado (MI, contorno y rayas). */
const SOLID_SQUARE = '■'
const HATCHED_SQUARE = '▨'

/**
 * Leyenda fija de las manos (U4): "■ MD" y "▨ MI" ("RH"/"LH" en `en-GB`). El
 * símbolo dice el relleno de cada mano, así que la leyenda no depende del color.
 */
export function HandLegend({ className }: { className?: string }): React.JSX.Element {
  const { t } = useTranslation('ui')
  const format = useMusicFormatter()
  const hands = [
    { hand: 'right', symbol: SOLID_SQUARE, color: 'var(--sona-color-hand-right)' },
    { hand: 'left', symbol: HATCHED_SQUARE, color: 'var(--sona-color-hand-left)' }
  ] as const
  return (
    <ul
      aria-label={t('stage.legend')}
      className={clsx('flex gap-3 rounded-sm bg-stage-bg px-2 py-1 text-sm', className)}
    >
      {hands.map(({ hand, symbol, color }) => (
        <li key={hand} className="flex items-center gap-1">
          <span aria-hidden="true" style={{ color }}>
            {symbol}
          </span>
          <abbr title={format.hand(hand)} className="no-underline">
            {format.hand(hand, true)}
          </abbr>
        </li>
      ))}
    </ul>
  )
}
