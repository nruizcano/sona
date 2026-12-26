import { clsx } from 'clsx'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScoreDocument } from '@shared/domain/score'
import type { ScoreView } from '@shared/domain/view'
import { Score } from '../score/Score'
import { useEditorUi, type WorkspaceMode } from '../stores/editorUiStore'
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
  const scoreRef = useRef<HTMLDivElement>(null)
  const waterfallMode = useWorkspaceSettings((state) => state.waterfallMode)

  // El compás del cursor se queda a la vista al moverlo y al cambiar de modo.
  useEffect(() => {
    scoreRef.current
      ?.querySelector('[data-cursor]')
      ?.closest('[role="img"]')
      ?.scrollIntoView?.({ block: mode === 'edit' ? 'nearest' : 'start' })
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
        />
      </div>
      <WorkspaceStage document={document} />
    </div>
  )
}
