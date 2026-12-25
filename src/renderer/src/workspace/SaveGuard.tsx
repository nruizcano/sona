import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker, type BlockerFunction } from 'react-router'
import { documentStore } from '../stores/documentStore'
import { useEditorUi } from '../stores/editorUiStore'
import { ControlledConfirmDialog } from '../ui/Dialog'

/**
 * Guarda lo pendiente sin esperar (ADR 0002 D5) al cambiar de modo, al perder el
 * foco la ventana, al salir del arreglo y al cerrar Sona. Para salir, primero se
 * guarda; si no se puede, pregunta.
 */
export function SaveGuard(): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const [failed, setFailed] = useState(false)
  /** Al salir, el foco es de la pantalla nueva: el diálogo no lo devuelve. */
  const leaving = useRef(false)

  useEffect(() => {
    void documentStore.getState().flush()
  }, [mode])

  useEffect(() => {
    const onBlur = (): void => void documentStore.getState().flush()
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      const { save, flush } = documentStore.getState()
      // Con un error ya se ha avisado de que cerrar pierde los cambios.
      if (save.status !== 'saving') return
      // Electron cancela el cierre sin preguntar; se cierra al terminar de guardar.
      event.preventDefault()
      void flush().then((ok) => {
        if (ok) window.close()
      })
    }
    window.addEventListener('blur', onBlur)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [])

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname &&
      documentStore.getState().save.status !== 'saved',
    []
  )
  const blocker = useBlocker(shouldBlock)

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let current = true
    void documentStore
      .getState()
      .flush()
      .then((ok) => {
        if (!current) return
        if (ok) blocker.proceed()
        else setFailed(true)
      })
    return () => {
      current = false
    }
  }, [blocker])

  return (
    <ControlledConfirmDialog
      open={failed && blocker.state === 'blocked'}
      tone="danger"
      title={t('leave.title')}
      description={t('leave.description')}
      confirmLabel={t('leave.discard')}
      cancelLabel={t('leave.stay')}
      restoreFocus={() => !leaving.current}
      onConfirm={() => {
        leaving.current = true
        blocker.proceed?.()
      }}
      onCancel={() => {
        leaving.current = false
        setFailed(false)
        blocker.reset?.()
      }}
    />
  )
}
