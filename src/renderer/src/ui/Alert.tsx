import { clsx } from 'clsx'
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'

export type AlertTone = 'danger' | 'warning' | 'success' | 'info'

export interface AlertProps {
  tone: AlertTone
  children: ReactNode
  /** Título opcional en negrita. */
  title?: ReactNode
  /**
   * `assertive`: `role="alert"`, solo para errores nuevos. `polite`:
   * `role="status"`, para estados ("Guardado"). Por defecto, `alert` en
   * `danger` y `status` en el resto.
   */
  live?: 'assertive' | 'polite'
  /** Acción del aviso (un botón). Los avisos que piden una acción no desaparecen solos (WCAG 2.2.1). */
  action?: ReactNode
  className?: string
}

const TONE = {
  danger: {
    icon: CircleAlert,
    classes: 'border-danger bg-danger-surface',
    iconClass: 'text-danger'
  },
  warning: {
    icon: TriangleAlert,
    classes: 'border-warning bg-warning-surface',
    iconClass: 'text-warning'
  },
  success: {
    icon: CircleCheck,
    classes: 'border-success bg-success-surface',
    iconClass: 'text-success'
  },
  info: { icon: Info, classes: 'border-info bg-info-surface', iconClass: 'text-info' }
} as const

/**
 * Aviso en línea (ADR 0014 D2): icono + texto, nunca solo el color. Un prefijo
 * oculto ("Error:", "Aviso:"…) dice el tipo a los lectores de pantalla.
 */
export function Alert({
  tone,
  children,
  title,
  live,
  action,
  className
}: AlertProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  const { icon, classes, iconClass } = TONE[tone]
  const role =
    (live ?? (tone === 'danger' ? 'assertive' : 'polite')) === 'assertive' ? 'alert' : 'status'
  return (
    <div
      role={role}
      className={clsx(
        'flex items-start gap-3 rounded-md border-thin p-3 text-text',
        classes,
        className
      )}
    >
      <Icon icon={icon} className={clsx('mt-0.5', iconClass)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p>
          <span className="sr-only">{t(`alertPrefix.${tone}`)} </span>
          {title && <strong className="me-1">{title}</strong>}
          {children}
        </p>
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}
