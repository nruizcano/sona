import { clsx } from 'clsx'
import { ExternalLink as ExternalLinkIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'

export interface ExternalLinkProps {
  /** Solo `https:`: `main` abre en el navegador del sistema únicamente esas URL. */
  href: `https://${string}`
  /** Texto visible del enlace (dice adónde lleva). */
  children: ReactNode
  className?: string
}

/**
 * Enlace a una web externa. Se abre en el navegador del sistema, no en una
 * ventana de Sona: `main` intercepta `target="_blank"` (`setWindowOpenHandler`
 * + `isSafeExternalUrl`). El aviso "se abre en el navegador" forma parte del
 * nombre accesible (texto `sr-only`) y el icono lo refuerza a la vista; es
 * decorativo. Subrayado, para no depender solo del color (WCAG 1.4.1).
 */
export function ExternalLink({ href, children, className }: ExternalLinkProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={clsx('text-accent underline', className)}
    >
      {/* En línea (no flex): así el espacio entra en el nombre accesible. */}
      {children} <span className="sr-only">{t('externalLink.opensInBrowser')}</span>
      <Icon icon={ExternalLinkIcon} size="inline" className="ms-1 inline-block align-[-0.125em]" />
    </a>
  )
}
