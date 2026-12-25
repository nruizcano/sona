import { clsx } from 'clsx'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi, WORKSPACE_MODES } from '../stores/editorUiStore'
import { buttonClasses } from '../ui/buttonStyles'
import { Icon } from '../ui/Icon'
import { CirclePlay, Pencil, Piano } from '../ui/icons'

const ICONS = { play: Piano, edit: Pencil, playback: CirclePlay } as const

/**
 * Selector de modo (H-040 CA1). Ctrl+1, Ctrl+2 y Ctrl+3 cambian de modo desde
 * cualquier punto de la pantalla; como el foco no se mueve, el cambio se anuncia.
 */
export function ModeSelector(): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const setMode = useEditorUi((state) => state.setMode)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // En Windows, AltGr llega como Ctrl+Alt: AltGr+2 escribe «@».
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
      const next = WORKSPACE_MODES[Number(event.key) - 1]
      if (!next) return
      event.preventDefault()
      setMode(next)
      setAnnouncement(t('modes.changed', { mode: t(`modes.${next}`) }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setMode, t])

  return (
    <div role="group" aria-label={t('modes.label')} className="flex flex-wrap gap-control-gap">
      {WORKSPACE_MODES.map((value, index) => {
        const active = value === mode
        const digit = index + 1
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            aria-keyshortcuts={`Control+${digit}`}
            onClick={() => setMode(value)}
            className={clsx(buttonClasses(), 'relative', active && 'border-accent bg-selection')}
          >
            <Icon icon={ICONS[value]} />
            {t(`modes.${value}`)}
            <kbd aria-hidden="true" className="text-sm text-muted">
              {t('modes.shortcut', { digit })}
            </kbd>
            {active && (
              // Marca con forma, no solo con color: se ve también con los temas de contraste.
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 border-b-4 border-accent"
              />
            )}
          </button>
        )
      })}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
