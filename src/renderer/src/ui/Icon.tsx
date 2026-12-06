import { clsx } from 'clsx'
import type { LucideIcon } from 'lucide-react'

export type { LucideIcon as IconComponent } from 'lucide-react'

export interface IconProps {
  /** Icono de Lucide (`import { Trash2 } from 'lucide-react'` dentro de `ui/`). */
  icon: LucideIcon
  /** `control`: el tamaño de los controles (D6); `inline`: el del texto que lo rodea. */
  size?: 'control' | 'inline'
  className?: string
}

const SIZE = {
  control: 'size-icon',
  inline: 'size-[1em]'
} as const

/**
 * Icono de la interfaz (ADR 0014 D12). Siempre decorativo (`aria-hidden`): el
 * nombre lo da el texto que lo acompaña o el `label` del botón. Trazo fino
 * desde `--sona-icon-stroke` y color `currentColor`, así que sigue al texto,
 * también con los temas de contraste de Windows.
 */
export function Icon({
  icon: Component,
  size = 'control',
  className
}: IconProps): React.JSX.Element {
  return (
    <Component
      aria-hidden="true"
      focusable="false"
      className={clsx('icon-stroke', SIZE[size], className)}
    />
  )
}
