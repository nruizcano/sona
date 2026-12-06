import { clsx } from 'clsx'
import type { ReactNode } from 'react'

export interface CardProps {
  children: ReactNode
  /** `raised`: diálogos y menús; `surface`: paneles y tarjetas. */
  elevation?: 'surface' | 'raised'
  /** Elemento semántico: `article` para un contenido con título, `section` o `div`. */
  as?: 'article' | 'section' | 'div'
  className?: string
}

const ELEVATION = {
  surface: 'bg-surface shadow-raised',
  raised: 'bg-surface-raised shadow-overlay'
} as const

/**
 * Tarjeta (ADR 0014 D2). Lleva siempre un borde fino: en oscuro y en alto
 * contraste la sombra no basta para separar superficies (D3).
 */
export function Card({
  children,
  elevation = 'surface',
  as: Element = 'div',
  className
}: CardProps): React.JSX.Element {
  return (
    <Element
      className={clsx(
        'rounded-lg border-thin border-border p-4 text-text',
        ELEVATION[elevation],
        className
      )}
    >
      {children}
    </Element>
  )
}

export interface ListRowProps {
  /** Acción principal: un enlace o botón con el título (la que leen los lectores). */
  primary: ReactNode
  /** Detalle secundario (fecha, artista…). */
  meta?: ReactNode
  /** Resto de acciones: botones visibles (o un menú cuando exista). */
  actions?: ReactNode
  className?: string
}

/**
 * Fila de lista (ADR 0014 D2): `<li>` con **una** acción principal y el resto
 * de acciones en botones visibles, sin elementos interactivos anidados.
 * Va dentro de un `<ul>`.
 */
export function ListRow({ primary, meta, actions, className }: ListRowProps): React.JSX.Element {
  return (
    <li
      className={clsx(
        'flex flex-wrap items-center gap-control-gap border-b-thin border-border py-2 last:border-b-0',
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        {primary}
        {meta && <span className="text-sm text-muted">{meta}</span>}
      </div>
      {actions && <div className="flex flex-wrap gap-control-gap">{actions}</div>}
    </li>
  )
}
