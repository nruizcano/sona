import { clsx } from 'clsx'
import type { ReactNode, Ref } from 'react'
import { usePageTitle } from '../router/usePageTitle'

export interface PageProps {
  /** Título visible (`<h1>`) de la pantalla, ya traducido. */
  title: string
  /** Título del documento si es distinto del visible (por defecto, `title`). */
  documentTitle?: string
  /** Acciones de la cabecera, junto al título y después de él en el orden de foco. */
  actions?: ReactNode
  /** Referencia al `<h1>`, para devolverle el foco (p. ej. al reintentar una carga). */
  titleRef?: Ref<HTMLHeadingElement>
  /**
   * Acompaña a otra pantalla que es la principal (la lista junto a la ficha,
   * SONA-54): su título baja a nivel 2 y no pone el título del documento. El
   * elemento no cambia, para no perder el foco ni la posición.
   */
  secondary?: boolean
  /** Título centrado (Inicio, SONA-55). */
  centered?: boolean
  children?: ReactNode
  className?: string
}

/**
 * Cuerpo de una pantalla dentro de `<main>` (ADR 0015 D5): pinta su
 * `<h1 tabIndex={-1}>` de inmediato (`AppShell` le pasa el foco al cambiar de
 * ruta) y pone el título del documento.
 */
export function Page({
  title,
  documentTitle,
  actions,
  titleRef,
  secondary = false,
  centered = false,
  children,
  className
}: PageProps): React.JSX.Element {
  usePageTitle(secondary ? null : (documentTitle ?? title))
  // La cabecera es siempre la misma estructura: si las acciones aparecen
  // después (al terminar de cargar), el `<h1>` no se vuelve a crear y no
  // pierde el foco.
  return (
    <div className={clsx('mx-auto flex w-full max-w-3xl flex-col gap-6 p-6', className)}>
      <div
        className={clsx(
          'flex flex-wrap items-center gap-4',
          centered ? 'justify-center text-center' : 'justify-between'
        )}
      >
        <h1
          ref={titleRef}
          tabIndex={-1}
          aria-level={secondary ? 2 : undefined}
          className="text-2xl"
        >
          {title}
        </h1>
        {actions}
      </div>
      {children}
    </div>
  )
}
