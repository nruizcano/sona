import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { buttonClasses, type ButtonVariant } from './buttonStyles'
import { Icon, type IconComponent } from './Icon'

const BACKDROP =
  'fixed inset-0 z-(--sona-z-overlay) bg-surface-sunken/70 transition-opacity duration-normal data-ending-style:opacity-0 data-starting-style:opacity-0'

const POPUP =
  'fixed top-1/2 left-1/2 z-(--sona-z-dialog) flex max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] -translate-1/2 flex-col gap-4 overflow-auto rounded-lg border-thin border-border bg-surface-raised p-6 text-text shadow-overlay transition duration-normal ease-enter data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'

const TITLE = 'text-xl font-heading'

interface TriggerProps {
  /** Texto del botón que abre el diálogo. */
  triggerLabel: ReactNode
  triggerVariant?: ButtonVariant
  triggerIcon?: IconComponent
}

export interface ConfirmDialogProps extends TriggerProps {
  title: ReactNode
  /** Qué va a pasar (y, si hay coste, cuánto: ADR 0006). */
  description: ReactNode
  /** Verbo de la acción ("Borrar", "Generar"), nunca "Aceptar" a secas. */
  confirmLabel: ReactNode
  cancelLabel?: ReactNode
  /** `danger` para acciones destructivas. */
  tone?: 'danger' | 'primary'
  onConfirm: () => void | Promise<void>
}

/**
 * Diálogo de confirmación (ADR 0014 D2): Base UI `AlertDialog`. Foco atrapado
 * dentro, `Escape` cierra y el foco vuelve al botón que lo abrió. El foco
 * inicial va a **Cancelar**: la acción destructiva o cara nunca lo tiene por
 * defecto.
 */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = 'secondary',
  triggerIcon,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm
}: ConfirmDialogProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  const [open, setOpen] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger className={buttonClasses(triggerVariant)}>
        {triggerIcon && <Icon icon={triggerIcon} />}
        {triggerLabel}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={BACKDROP} />
        <AlertDialog.Popup className={POPUP} initialFocus={cancelRef}>
          <AlertDialog.Title className={TITLE}>{title}</AlertDialog.Title>
          <AlertDialog.Description>{description}</AlertDialog.Description>
          <div className="flex flex-wrap justify-end gap-control-gap">
            <AlertDialog.Close ref={cancelRef} className={buttonClasses('secondary')}>
              {cancelLabel ?? t('cancel')}
            </AlertDialog.Close>
            <button
              type="button"
              className={buttonClasses(tone)}
              onClick={() => {
                void Promise.resolve(onConfirm()).finally(() => setOpen(false))
              }}
            >
              {confirmLabel}
            </button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

export interface DialogProps extends TriggerProps {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
}

/**
 * Diálogo normal (ADR 0014 D2): Base UI `Dialog`, con botón de cerrar con
 * nombre accesible. Mismo comportamiento de foco que el de confirmación.
 */
export function Dialog({
  triggerLabel,
  triggerVariant = 'secondary',
  triggerIcon,
  title,
  description,
  children
}: DialogProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger className={buttonClasses(triggerVariant)}>
        {triggerIcon && <Icon icon={triggerIcon} />}
        {triggerLabel}
      </BaseDialog.Trigger>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={BACKDROP} />
        <BaseDialog.Popup className={POPUP}>
          <div className="flex items-start justify-between gap-control-gap">
            <BaseDialog.Title className={TITLE}>{title}</BaseDialog.Title>
            <BaseDialog.Close aria-label={t('close')} className={buttonClasses('quiet')}>
              <Icon icon={X} />
            </BaseDialog.Close>
          </div>
          {description && <BaseDialog.Description>{description}</BaseDialog.Description>}
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
