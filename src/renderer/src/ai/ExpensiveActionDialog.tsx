import { useTranslation } from 'react-i18next'
import { useFormatters } from '../i18n/format'
import { ControlledConfirmDialog } from '../ui/Dialog'

/** Importes del aviso, en euros (los calcula `main`, ADR 0006 D10). */
export interface ExpensiveActionCost {
  typicalEur: number
  worstCaseEur: number
}

export interface ExpensiveActionDialogProps {
  open: boolean
  /** Coste de la acción (se conserva el último mientras el diálogo se cierra). */
  cost: ExpensiveActionCost
  /** Qué se va a hacer ("¿Generar el contexto con IA?"). */
  title: string
  /** Verbo del botón ("Generar"). Por defecto, "Continuar". */
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Aviso antes de una acción cara de IA (H-073 CA3; ADR 0006 D4;
 * `accesibilidad.md` §5): `AlertDialog` cuyo título dice qué se va a hacer y
 * cuya descripción da el coste aproximado en euros, típico y máximo. El foco
 * inicial va a **Cancelar**. Se usa con `useExpensiveActionConfirm`.
 */
export function ExpensiveActionDialog({
  open,
  cost,
  title,
  confirmLabel,
  onConfirm,
  onCancel
}: ExpensiveActionDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const fmt = useFormatters()
  return (
    <ControlledConfirmDialog
      open={open}
      title={title}
      description={t('expensiveAction.description', {
        typical: fmt.eur(cost.typicalEur),
        worstCase: fmt.eur(cost.worstCaseEur)
      })}
      confirmLabel={confirmLabel ?? t('expensiveAction.confirm')}
      tone="primary"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
