import { useTranslation } from 'react-i18next'
import type { IpcError } from '@shared/ipc/errors'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

/** Final de los formularios de un arreglo: el error del envío, Cancelar y la acción. */
export function ArrangementFormActions({
  submitLabel,
  busy,
  error,
  errorTitle,
  onCancel
}: {
  submitLabel: string
  busy: boolean
  error: IpcError | null | undefined
  errorTitle: string
  onCancel: () => void
}): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const errorMessage = useErrorMessage()
  return (
    <>
      {error !== undefined && (
        <Alert tone="danger" title={errorTitle}>
          {errorMessage(error).text}
        </Alert>
      )}
      <div className="flex flex-wrap justify-end gap-control-gap">
        <Button onClick={onCancel}>{t('cancel')}</Button>
        <Button type="submit" variant="primary" loading={busy} aria-disabled={busy || undefined}>
          {submitLabel}
        </Button>
      </div>
    </>
  )
}
