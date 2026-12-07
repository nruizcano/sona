import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IpcError } from '@shared/ipc/errors'
import { useErrorMessage } from '../lib/errorMessages'
import { Card } from '../ui/Card'

type VersionState =
  | { status: 'loading' }
  | { status: 'ready'; version: string }
  /** `error: null` si el puente rechazó la promesa. */
  | { status: 'error'; error: IpcError | null }

/**
 * Ajustes › Acerca de (P7): la versión de la app. Los créditos y los enlaces
 * de las fuentes llegan con SONA-33.
 */
export function AboutSettings(): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const [version, setVersion] = useState<VersionState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    window.sona.app.getVersion().then(
      (result) => {
        if (cancelled) return
        setVersion(
          result.ok
            ? { status: 'ready', version: result.value }
            : { status: 'error', error: result.error }
        )
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5): si la
        // promesa se rechaza es un fallo del puente.
        console.error('[ipc] app:getVersion rechazada', error)
        if (!cancelled) setVersion({ status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Card>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
        <dt>{t('version')}</dt>
        <dd>
          {version.status === 'ready'
            ? version.version
            : version.status === 'error'
              ? errorMessage(version.error).text
              : t('loading')}
        </dd>
      </dl>
    </Card>
  )
}
