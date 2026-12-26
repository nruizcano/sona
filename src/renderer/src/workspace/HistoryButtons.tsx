import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { documentStore, useDocument } from '../stores/documentStore'
import { Button } from '../ui/Button'
import { Redo2, Undo2 } from '../ui/icons'

type HistoryAction = 'undo' | 'redo'

/** Qué pide el teclado: Ctrl+Z, y Ctrl+Y o Ctrl+Mayús+Z. */
function actionOf(event: KeyboardEvent): HistoryAction | null {
  if (!event.ctrlKey || event.altKey || event.metaKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  return key === 'y' && !event.shiftKey ? 'redo' : null
}

/**
 * Deshacer y rehacer (H-049, SONA-62), con sus atajos desde cualquier punto de
 * la pantalla. Se anuncia qué se ha deshecho o rehecho: el foco no se mueve.
 */
export function HistoryButtons(): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const canUndo = useDocument((state) => state.past.length > 0)
  const canRedo = useDocument((state) => state.future.length > 0)
  const [announcement, setAnnouncement] = useState({ id: 0, text: '' })

  const run = useCallback(
    (action: HistoryAction) => {
      const label = documentStore.getState()[action]()
      const text = label
        ? t(`history.${action}Done`, { edit: t(`edits.${label}`) })
        : t(`history.${action}Nothing`)
      setAnnouncement(({ id }) => ({ id: id + 1, text }))
    },
    [t]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const action = actionOf(event)
      // En un campo de texto deshacen lo escrito.
      const inText =
        event.target instanceof Element &&
        event.target.closest('input, textarea, [contenteditable]') !== null
      if (!action || inText) return
      event.preventDefault()
      run(action)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [run])

  return (
    <div role="group" aria-label={t('history.label')} className="flex gap-control-gap">
      {/* `aria-disabled` y no `disabled`: al deshacer el último paso no se pierde el foco. */}
      <Button
        iconOnly
        icon={Undo2}
        label={t('history.undo')}
        aria-disabled={!canUndo}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        onClick={() => run('undo')}
      />
      <Button
        iconOnly
        icon={Redo2}
        label={t('history.redo')}
        aria-disabled={!canRedo}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        onClick={() => run('redo')}
      />
      <p role="status" className="sr-only">
        {/* Con otra `key`, dos anuncios iguales seguidos se leen los dos. */}
        <span key={announcement.id}>{announcement.text}</span>
      </p>
    </div>
  )
}
