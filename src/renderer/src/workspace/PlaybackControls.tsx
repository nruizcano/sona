import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScoreDocument } from '@shared/domain/score'
import { useEditorUi } from '../stores/editorUiStore'
import {
  PLAYBACK_HANDS,
  PLAYBACK_SPEEDS,
  playbackStore,
  usePlayback
} from '../stores/playbackStore'
import { useWorkspaceSettings } from '../stores/workspaceSettingsStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Play, Square } from '../ui/icons'
import { Select } from '../ui/Select'
import { Switch } from '../ui/Switch'

const INLINE = 'flex-row! items-center gap-2! whitespace-nowrap'

/**
 * Reproducir y Parar, y a qué tempo y qué manos (SONA-68, H-050). Un solo botón,
 * que no pierde el foco. Ctrl+Espacio hace lo mismo desde cualquier punto.
 */
export function PlaybackControls({
  document,
  empty
}: {
  document: ScoreDocument
  /** No hay notas que reproducir. */
  empty: boolean
}): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const setMode = useEditorUi((state) => state.setMode)
  const { status, failed, speed, hands, setSpeed, setHands } = usePlayback((state) => state)
  const noteSound = useWorkspaceSettings((state) => state.noteSound)
  const setNoteSound = useWorkspaceSettings((state) => state.setNoteSound)
  const saveFailed = useWorkspaceSettings((state) => state.saveFailed)
  const [used, setUsed] = useState(false)

  // Si la partitura cambia o se sale del arreglo, lo que sonaba ya no vale.
  useEffect(() => () => playbackStore.getState().stop(), [document])

  const toggle = useCallback(() => {
    const playback = playbackStore.getState()
    if (playback.status !== 'stopped') {
      playback.stop()
      return
    }
    if (empty) return
    setUsed(true)
    // Las notas caen en Reproducir; en Editar se puede escuchar sin salir.
    if (mode === 'play') setMode('playback')
    void playback.play(document)
  }, [document, empty, mode, setMode])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || !event.ctrlKey) return
      if (event.altKey || event.shiftKey || event.metaKey) return
      // Que no pulse además el botón que tenga el foco.
      event.preventDefault()
      if (!event.repeat) toggle()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggle])

  const stopped = status === 'stopped'
  return (
    <>
      <Button
        icon={stopped ? Play : Square}
        aria-disabled={stopped && empty}
        aria-keyshortcuts="Control+Space"
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        onClick={toggle}
      >
        {t(`playback.${stopped ? 'play' : status === 'loading' ? 'loading' : 'stop'}`)}
        <kbd aria-hidden="true" className="text-sm font-normal opacity-80">
          {t('playback.shortcut')}
        </kbd>
      </Button>
      {mode !== 'play' && (
        <>
          <Select
            label={t('playback.speed')}
            value={speed}
            className={INLINE}
            onChange={(event) => {
              const next = PLAYBACK_SPEEDS.find((value) => value === Number(event.target.value))
              if (next) setSpeed(next)
            }}
          >
            {PLAYBACK_SPEEDS.map((value) => (
              <option key={value} value={value}>
                {t('playback.percent', { value: value / 100 })}
              </option>
            ))}
          </Select>
          <Select
            label={t('playback.hands')}
            value={hands}
            className={INLINE}
            onChange={(event) => {
              const next = PLAYBACK_HANDS.find((value) => value === event.target.value)
              if (next) setHands(next)
            }}
          >
            {PLAYBACK_HANDS.map((value) => (
              <option key={value} value={value}>
                {t(`playback.handOptions.${value}`)}
              </option>
            ))}
          </Select>
        </>
      )}
      {mode === 'edit' && (
        <>
          <Switch
            label={t('playback.noteSound')}
            checked={noteSound}
            onCheckedChange={(checked) => void setNoteSound(checked)}
          />
          <p role="status" className="text-sm empty:hidden">
            {saveFailed && t('waterfall.saveFailed')}
          </p>
        </>
      )}
      {failed && (
        <Alert tone="danger" title={t('playback.failed')} className="w-full">
          {t('playback.failedHelp')}
        </Alert>
      )}
      <p role="status" className="sr-only">
        {used && !failed && t(`playback.${stopped ? 'stopped' : status}`)}
      </p>
    </>
  )
}
