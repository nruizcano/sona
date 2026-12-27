import { clsx } from 'clsx'
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id, ScoreDocument } from '@shared/domain/score'
import type { ScoreView } from '@shared/domain/view'
import { Score } from '../score/Score'
import { useEditorUi, type WorkspaceMode } from '../stores/editorUiStore'
import { playbackStore, usePlayback } from '../stores/playbackStore'
import { useWorkspaceSettings } from '../stores/workspaceSettingsStore'
import { WorkspaceStage } from './WorkspaceStage'

/**
 * Alto de la partitura, la cascada y el piano en cada modo (P4). Los 320 px son un
 * sistema entero, que no escala con el texto. Con menos sitio se desplaza la pantalla.
 */
const ROWS: Record<WorkspaceMode, string> = {
  play: 'min-h-160 grid-rows-[320px_minmax(11rem,1fr)_auto]',
  edit: 'min-h-96 grid-rows-[minmax(0,1fr)]',
  playback: 'min-h-160 grid-rows-[minmax(320px,3fr)_minmax(11rem,2fr)_auto]'
}
/** Sin cascada, su sitio es para la partitura: solo queda la barra con el selector. */
const NO_WATERFALL_ROWS = 'min-h-128 grid-rows-[minmax(320px,1fr)_auto_auto]'

function midiOf({ measures }: ScoreView, noteId: Id): number | undefined {
  for (const { staves } of measures) {
    for (const { voices } of staves) {
      for (const voice of voices) {
        for (const event of voice?.events ?? []) {
          const note = event.kind === 'chord' && event.notes.find(({ id }) => id === noteId)
          if (note) return note.midi
        }
      }
    }
  }
  return undefined
}

/**
 * Partitura, cascada y piano. Las tres están siempre montadas y cada modo solo
 * cambia lo que ocupan (ADR 0003 D4): así nada pierde su estado al cambiar.
 */
export function WorkspaceZones({
  document,
  view
}: {
  document: ScoreDocument
  view: ScoreView
}): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const cursor = useEditorUi((state) => state.cursorMeasureId)
  const setCursor = useEditorUi((state) => state.setCursor)
  const setSelection = useEditorUi((state) => state.setSelection)
  const scoreRef = useRef<HTMLDivElement>(null)
  const waterfallMode = useWorkspaceSettings((state) => state.waterfallMode)

  const playing = usePlayback((state) => state.status === 'playing')
  const position = usePlayback((state) => state.position)
  const preview = usePlayback((state) => state.preview)
  const noteSound = useWorkspaceSettings((state) => state.noteSound)
  const selectNote = useCallback(
    (noteId: Id | null) => {
      setSelection(noteId === null ? [] : [noteId])
      const midi = noteId === null ? undefined : midiOf(view, noteId)
      if (noteSound && midi !== undefined) void preview(midi)
    },
    [noteSound, preview, setSelection, view]
  )

  // El compás del cursor se queda a la vista al moverlo y al cambiar de modo.
  useEffect(() => {
    const zone = scoreRef.current
    const system = zone?.querySelector('[data-cursor]')?.closest('[role="img"]')
    if (!zone || !system) return
    if (playbackStore.getState().status !== 'stopped') {
      // Solo la partitura: con la ventana baja, Parar se queda donde está.
      const { top, bottom } = system.getBoundingClientRect()
      const visible = zone.getBoundingClientRect()
      if (top < visible.top || bottom > visible.bottom) zone.scrollTop += top - visible.top
      return
    }
    system.scrollIntoView?.({ block: mode === 'edit' ? 'nearest' : 'start' })
  }, [cursor, mode])

  const rows = mode !== 'edit' && waterfallMode === 'none' ? NO_WATERFALL_ROWS : ROWS[mode]
  return (
    <div data-mode={mode} className={clsx('grid flex-1 gap-2', rows)}>
      <div
        ref={scoreRef}
        role="region"
        aria-label={t('zones.score')}
        // Se desplaza con las flechas aunque dentro no haya nada que enfocar.
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
        tabIndex={0}
        className="min-h-0 [scrollbar-gutter:stable] overflow-y-auto rounded-md border-thin border-border bg-(--sona-color-score-bg) p-2"
      >
        <Score
          view={view}
          label={t('zones.score')}
          cursorMeasureId={cursor}
          onMeasureClick={setCursor}
          onNoteClick={mode === 'edit' ? selectNote : undefined}
          playhead={playing ? position : undefined}
        />
      </div>
      <WorkspaceStage document={document} />
    </div>
  )
}
