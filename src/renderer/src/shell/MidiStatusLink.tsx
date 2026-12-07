import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useMidiStatus } from '../midi/useMidiStatus'
import { paths } from '../router/paths'
import { Icon } from '../ui/Icon'
import { Piano, Unplug } from '../ui/icons'
import { Tooltip } from '../ui/Tooltip'

/**
 * Estado del piano MIDI al pie de la barra lateral (P0, SONA-23 CA3): el
 * nombre de la entrada o "No conectado". Es un enlace a Ajustes › Piano. El
 * icono cambia de forma (piano / enchufe suelto), no solo de color. Los
 * cambios de conexión se anuncian con `role="status"` (educado, sin mover el
 * foco); el estado inicial no se anuncia.
 */
export function MidiStatusLink({ collapsed = false }: { collapsed?: boolean }): React.JSX.Element {
  const { t } = useTranslation('shell')
  const { connected, text, announcement } = useMidiStatus()
  const label = t('midi.linkLabel', { status: text })

  return (
    <>
      <Tooltip label={label} disabled={!collapsed} side="right">
        <Link
          to={paths.settings('piano')}
          // Siempre con nombre explícito ("Piano MIDI: FP-30X"), que contiene el texto visible.
          aria-label={label}
          className={clsx(
            'flex min-h-control min-w-target items-center gap-control-gap rounded-md px-2 py-1 text-text transition hover:bg-selection',
            collapsed && 'justify-center'
          )}
        >
          <Icon icon={connected ? Piano : Unplug} />
          {!collapsed && (
            <span className="flex min-w-0 flex-col">
              <span className="text-sm text-muted">{t('midi.label')}</span>
              <span className={clsx('break-words', connected && 'font-strong')}>{text}</span>
            </span>
          )}
        </Link>
      </Tooltip>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  )
}
