import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '../router/paths'

export interface AiKeyRequiredNoticeProps {
  /**
   * Id del texto, para enlazarlo con `aria-describedby` desde el control de IA
   * desactivado: así el lector de pantalla dice por qué no se puede usar.
   */
  id?: string
  className?: string
}

/**
 * Aviso junto a una función de IA desactivada porque no hay clave (H-070 CA3):
 * "Para usar la IA, añade tu clave de la API de Claude en Ajustes." y un enlace
 * a Ajustes › IA. Es un texto estático, no una región viva: se pinta con la
 * pantalla y no se anuncia solo (lo leen el recorrido normal y el
 * `aria-describedby` del control).
 *
 * Uso, con `useAiKeyStatus()`:
 *
 * ```tsx
 * const { configured } = useAiKeyStatus()
 * <Button disabled={configured !== true} aria-describedby={configured === false ? noticeId : undefined}>…</Button>
 * {configured === false && <AiKeyRequiredNotice id={noticeId} />}
 * ```
 */
export function AiKeyRequiredNotice({
  id,
  className
}: AiKeyRequiredNoticeProps): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      <p id={id} className="text-muted">
        {t('aiKeyRequired.text')}
      </p>
      <p>
        <Link to={paths.settings('ai')} className="text-accent underline">
          {t('aiKeyRequired.link')}
        </Link>
      </p>
    </div>
  )
}
