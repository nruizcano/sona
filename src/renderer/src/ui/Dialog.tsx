import { AlertDialog } from '@base-ui/react/alert-dialog'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useRef, useState, type ReactNode, type Ref } from 'react'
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

interface ConfirmContentProps {
  title: ReactNode
  /** Qué va a pasar (y, si hay coste, cuánto: ADR 0006). */
  description: ReactNode
  /** Verbo de la acción ("Borrar", "Generar"), nunca "Aceptar" a secas. */
  confirmLabel: ReactNode
  cancelLabel?: ReactNode
  /** `danger` para acciones destructivas. */
  tone?: 'danger' | 'primary'
}

export interface ConfirmDialogProps extends TriggerProps, ConfirmContentProps {
  onConfirm: () => void | Promise<void>
}

/** Contenido común de los diálogos de confirmación: foco inicial en **Cancelar**. */
function ConfirmPopup({
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  restoreFocus
}: ConfirmContentProps & {
  onConfirm: () => void
  restoreFocus?: () => boolean | HTMLElement | null
}): React.JSX.Element {
  const { t } = useTranslation('ui')
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <AlertDialog.Portal>
      <AlertDialog.Backdrop className={BACKDROP} />
      <AlertDialog.Popup className={POPUP} initialFocus={cancelRef} finalFocus={restoreFocus}>
        <AlertDialog.Title className={TITLE}>{title}</AlertDialog.Title>
        <AlertDialog.Description>{description}</AlertDialog.Description>
        <div className="flex flex-wrap justify-end gap-control-gap">
          <AlertDialog.Close ref={cancelRef} className={buttonClasses('secondary')}>
            {cancelLabel ?? t('cancel')}
          </AlertDialog.Close>
          <button type="button" className={buttonClasses(tone)} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </AlertDialog.Popup>
    </AlertDialog.Portal>
  )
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
  onConfirm,
  ...content
}: ConfirmDialogProps): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger className={buttonClasses(triggerVariant)}>
        {triggerIcon && <Icon icon={triggerIcon} />}
        {triggerLabel}
      </AlertDialog.Trigger>
      <ConfirmPopup
        {...content}
        onConfirm={() => {
          void Promise.resolve(onConfirm()).finally(() => setOpen(false))
        }}
      />
    </AlertDialog.Root>
  )
}

export interface ControlledConfirmDialogProps extends ConfirmContentProps {
  open: boolean
  /** Confirmar: quien lo usa cierra el diálogo (pone `open` a `false`). */
  onConfirm: () => void
  /** Cancelar, `Escape` o clic fuera. */
  onCancel: () => void
  /**
   * `false` si al cerrarse el foco no debe volver a donde estaba (se cambia de
   * pantalla), o el elemento al que debe ir (el de antes va a desaparecer).
   */
  restoreFocus?: () => boolean | HTMLElement | null
}

/**
 * Diálogo de confirmación **sin botón propio**: lo abre el código (p. ej.
 * antes de lanzar una acción cara de IA, ADR 0006 D4). Mismo comportamiento
 * que `ConfirmDialog`; al cerrarse, el foco vuelve al elemento que lo tenía
 * antes de abrirlo (el botón de la acción).
 */
export function ControlledConfirmDialog({
  open,
  onConfirm,
  onCancel,
  tone = 'primary',
  ...content
}: ControlledConfirmDialogProps): React.JSX.Element {
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
    >
      <ConfirmPopup {...content} tone={tone} onConfirm={onConfirm} />
    </AlertDialog.Root>
  )
}

export interface DialogProps extends TriggerProps {
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  triggerRef?: Ref<HTMLButtonElement>
  /** Con `onOpenChange`, lo abre y lo cierra quien lo usa (p. ej. al guardar su formulario). */
  open?: boolean
  onOpenChange?: (open: boolean) => void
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
  children,
  triggerRef,
  open,
  onOpenChange
}: DialogProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Trigger ref={triggerRef} className={buttonClasses(triggerVariant)}>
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
