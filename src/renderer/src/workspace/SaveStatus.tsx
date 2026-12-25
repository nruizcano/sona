import { clsx } from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useErrorMessage } from '../lib/errorMessages'
import { useDocument } from '../stores/documentStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { LightLoader } from '../ui/LightLoader'

/**
 * "Guardado" o, mientras se guarda, un anillo de luz en lugar de "Guardando…"
 * (H-051 CA1; lo pidió la autora). Donde no hay luz se ve el texto. Al lector de pantalla solo se le dice
 * "Guardado" cuando termina: anunciar cada cambio sería ruido.
 */
export function SaveStatus(): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const status = useDocument((state) => state.save.status)
  const [announcement, setAnnouncement] = useState('')
  const previous = useRef(status)

  useEffect(() => {
    const was = previous.current
    previous.current = status
    if (was === status) return
    // En otra tarea: así cada guardado cambia el texto y se vuelve a anunciar.
    const timer = setTimeout(() => setAnnouncement(status === 'saved' ? t('save.saved') : ''))
    return () => clearTimeout(timer)
  }, [status, t])

  return (
    <>
      {/* Ancho fijo: lo que va detrás no se mueve al cambiar el estado. */}
      <div className="relative flex min-h-6 min-w-22 items-center text-sm text-muted">
        {status === 'saving' && <LightLoader variant="ring" inline />}
        <p className={clsx(status === 'saving' && 'light-loader-text')}>{t(`save.${status}`)}</p>
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  )
}

/** Aviso de que lo que se ve no está guardado (CA3), con lo que se puede hacer. */
export function SaveError({ id }: { id: string }): React.JSX.Element | null {
  const { t } = useTranslation('workspace')
  const errorMessage = useErrorMessage()
  const save = useDocument((state) => state.save)
  const flush = useDocument((state) => state.flush)
  const load = useDocument((state) => state.load)
  if (save.status !== 'error') return null

  // La guardada es más nueva que la de partida: reintentar no serviría.
  const conflict = save.error?.code === 'CONFLICT'
  return (
    <Alert
      tone="danger"
      title={t('save.errorTitle')}
      action={
        conflict ? (
          <Button onClick={() => void load(id)}>{t('save.reload')}</Button>
        ) : (
          <Button onClick={() => void flush()}>{t('save.retry')}</Button>
        )
      }
    >
      <p>{conflict ? t('save.conflict') : errorMessage(save.error).text}</p>
      <p>{t('save.stillHere')}</p>
    </Alert>
  )
}
