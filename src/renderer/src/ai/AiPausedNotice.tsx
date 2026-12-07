import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormatters } from '../i18n/format'
import { paths } from '../router/paths'
import { Alert } from '../ui/Alert'
import { ExternalLink } from '../ui/ExternalLink'
import { ANTHROPIC_CONSOLE_URLS } from './anthropicConsole'
import type { AiPauseReason } from './useAiSpend'

export interface AiPausedNoticeProps {
  /** `null`: la IA no está en pausa y no se pinta nada (pero la región viva sigue montada). */
  reason: AiPauseReason | null
  /**
   * Id del texto del motivo, para enlazarlo con `aria-describedby` desde el
   * control de IA desactivado (como `AiKeyRequiredNotice`).
   */
  id?: string
  /** Enlace a Ajustes › IA con el motivo `budget` (no hace falta dentro de Ajustes). */
  showSettingsLink?: boolean
  className?: string
}

/**
 * Aviso de **IA en pausa** (H-073 CA4; `accesibilidad.md` §5, "Diálogos de la
 * IA"): dice el motivo con texto e icono, y cómo reanudarla (Ajustes › IA o la
 * consola de Anthropic). El resto de la app sigue funcionando.
 *
 * La región viva (`role="status"`) está **siempre montada**, aunque no haya
 * pausa: así, cuando la pausa llega en mitad del uso (tras un
 * `ai.spendChanged`), el lector de pantalla la anuncia sin mover el foco.
 *
 * Uso, con `useAiSpend()` (con `CREDIT_EXHAUSTED`, la función pasa
 * `{ kind: 'credit' }` hasta el siguiente intento correcto):
 *
 * ```tsx
 * const { pauseReason: reason } = useAiSpend()
 * <Button disabled={reason !== null} aria-describedby={reason ? noticeId : undefined}>…</Button>
 * <AiPausedNotice reason={reason} id={noticeId} />
 * ```
 */
export function AiPausedNotice({
  reason,
  id,
  showSettingsLink = true,
  className
}: AiPausedNoticeProps): React.JSX.Element {
  const { t } = useTranslation()
  const fmt = useFormatters()

  function renderAlert(paused: AiPauseReason): React.JSX.Element {
    const text =
      paused.kind === 'credit'
        ? t('aiPaused.credit')
        : t('aiPaused.budget', { limit: fmt.eur(paused.limitEur) })
    let action: React.ReactNode = undefined
    if (paused.kind === 'credit') {
      action = (
        <ExternalLink href={ANTHROPIC_CONSOLE_URLS.billing}>
          {t('aiPaused.consoleLink')}
        </ExternalLink>
      )
    } else if (showSettingsLink) {
      action = (
        <Link to={paths.settings('ai')} className="text-accent underline">
          {t('aiPaused.settingsLink')}
        </Link>
      )
    }
    return (
      <Alert tone="warning" live="off" title={t('aiPaused.title')} action={action}>
        <span id={id}>{text}</span>
      </Alert>
    )
  }

  return (
    <div role="status" className={className}>
      {reason && renderAlert(reason)}
    </div>
  )
}
