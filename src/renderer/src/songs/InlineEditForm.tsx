import {
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode
} from 'react'
import { useTranslation } from 'react-i18next'
import type { IpcError } from '@shared/ipc/errors'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { useUnsavedEdit } from './unsavedEdits'

export interface InlineEditFormProps {
  /** Nombre accesible del formulario: dice qué se edita ("Editar tonalidad"). */
  label: string
  /** Se está guardando: "Guardar" muestra "Cargando…" y no envía otra vez. */
  saving: boolean
  /** Error del canal (no de validación): va junto a los botones. `undefined` si no hay. */
  error: IpcError | null | undefined
  /** Texto que precede al error del canal ("No se ha podido guardar."). */
  errorTitle: string
  onSubmit: () => void
  onCancel: () => void
  children: ReactNode
}

/**
 * Formulario de edición en línea de la ficha (P3, SONA-36): sustituye al dato
 * en su sitio, con Guardar y Cancelar. `Escape` cancela desde cualquier
 * control del formulario. Quien lo usa valida, mueve el foco al abrir y lo
 * devuelve al botón "Editar" al cerrar.
 *
 * Cuenta como edición sin guardar (SONA-54) desde que se escribe o elige algo,
 * o se pulsa uno de sus botones (añadir o mover una sección, pegar la letra…).
 */
export function InlineEditForm({
  label,
  saving,
  error,
  errorTitle,
  onSubmit,
  onCancel,
  children
}: InlineEditFormProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const [dirty, setDirty] = useState(false)
  useUnsavedEdit(dirty)

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!saving) onSubmit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>): void {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      onCancel()
    }
  }

  function handleClick(event: MouseEvent<HTMLFormElement>): void {
    const button = event.target instanceof Element ? event.target.closest('button') : null
    if (button && !button.closest('[data-form-actions]')) setDirty(true)
  }

  return (
    // El formulario recibe `Escape` de sus controles (no es interactivo en sí).
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions
    <form
      noValidate
      aria-label={label}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      onInput={() => setDirty(true)}
      onClick={handleClick}
      className="flex flex-col gap-4"
    >
      {children}
      {error !== undefined && (
        <Alert tone="danger" title={errorTitle}>
          {errorMessage(error).text}
        </Alert>
      )}
      <div data-form-actions className="flex flex-wrap gap-control-gap">
        <Button
          type="submit"
          variant="primary"
          loading={saving}
          aria-disabled={saving || undefined}
        >
          {t('edit.save')}
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          {t('edit.cancel')}
        </Button>
      </div>
    </form>
  )
}
