import { useCallback, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useBlocker, type BlockerFunction } from 'react-router'
import { deletedTitleFrom } from '../library/libraryLocationState'
import { ControlledConfirmDialog } from '../ui/Dialog'
import { UnsavedEditsContext, type RegisterUnsavedEdit } from './unsavedEdits'

/**
 * Pide confirmación antes de cambiar de canción, cerrar la ficha o ir a otra
 * pantalla si hay una edición sin guardar (SONA-54; ADR 0015 D6). Borrar la
 * canción ya se ha confirmado: no pregunta otra vez.
 */
export function UnsavedEditsGuard({ children }: { children: ReactNode }): React.JSX.Element {
  const { t } = useTranslation('song')
  const edits = useRef(0)
  /** Al salir, el foco es de la pantalla nueva: el diálogo no lo devuelve. */
  const leaving = useRef(false)

  const register = useCallback<RegisterUnsavedEdit>(() => {
    edits.current += 1
    return () => {
      edits.current -= 1
    }
  }, [])

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      edits.current > 0 &&
      currentLocation.pathname !== nextLocation.pathname &&
      deletedTitleFrom(nextLocation.state) === null,
    []
  )
  const blocker = useBlocker(shouldBlock)

  return (
    <UnsavedEditsContext value={register}>
      {children}
      <ControlledConfirmDialog
        open={blocker.state === 'blocked'}
        tone="danger"
        title={t('unsaved.title')}
        description={t('unsaved.description')}
        confirmLabel={t('unsaved.discard')}
        cancelLabel={t('unsaved.keep')}
        restoreFocus={() => !leaving.current}
        onConfirm={() => {
          leaving.current = true
          blocker.proceed?.()
        }}
        onCancel={() => {
          leaving.current = false
          blocker.reset?.()
        }}
      />
    </UnsavedEditsContext>
  )
}
