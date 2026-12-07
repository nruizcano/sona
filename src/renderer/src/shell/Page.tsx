import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { usePageTitle } from '../router/usePageTitle'

export interface PageProps {
  /** Título visible (`<h1>`) de la pantalla, ya traducido. */
  title: string
  /** Título del documento si es distinto del visible (por defecto, `title`). */
  documentTitle?: string
  children?: ReactNode
  className?: string
}

/**
 * Cuerpo de una pantalla dentro de `<main>` (ADR 0015 D5): pinta su
 * `<h1 tabIndex={-1}>` de inmediato (`AppShell` le pasa el foco al cambiar de
 * ruta) y pone el título del documento.
 */
export function Page({ title, documentTitle, children, className }: PageProps): React.JSX.Element {
  usePageTitle(documentTitle ?? title)
  return (
    <div className={clsx('mx-auto flex w-full max-w-3xl flex-col gap-6 p-6', className)}>
      <h1 tabIndex={-1} className="text-2xl">
        {title}
      </h1>
      {children}
    </div>
  )
}
