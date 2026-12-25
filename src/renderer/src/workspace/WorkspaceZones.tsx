import { clsx } from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScoreView } from '@shared/domain/view'
import { PianoKeyboard, type KeyHand } from '../piano/PianoKeyboard'
import { Score } from '../score/Score'
import { useEditorUi, type WorkspaceMode } from '../stores/editorUiStore'
import { useThemeColors } from '../theme/colors'
import { HandLegend, Stage } from '../ui/Stage'

/**
 * Alto de la partitura, la cascada y el piano en cada modo (P4). Los 320 px son un
 * sistema entero, que no escala con el texto. Con menos sitio se desplaza la pantalla.
 */
const ROWS: Record<WorkspaceMode, string> = {
  play: 'min-h-144 grid-rows-[320px_minmax(8rem,1fr)_auto]',
  edit: 'min-h-96 grid-rows-[minmax(0,1fr)]',
  playback: 'min-h-144 grid-rows-[minmax(320px,3fr)_minmax(8rem,2fr)_auto]'
}

/** Aún no se dibuja lo que suena: llega con la cascada (SONA-67). */
const NO_KEYS: ReadonlyMap<number, KeyHand> = new Map()

/**
 * Partitura, cascada y piano. Las tres están siempre montadas y cada modo solo
 * cambia lo que ocupan (ADR 0003 D4): así nada pierde su estado al cambiar.
 */
export function WorkspaceZones({ view }: { view: ScoreView }): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const cursor = useEditorUi((state) => state.cursorMeasureId)
  const setCursor = useEditorUi((state) => state.setCursor)
  const scoreRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<HTMLElement | null>(null)
  const colors = useThemeColors(stage).stage

  // El compás del cursor se queda a la vista al moverlo y al cambiar de modo.
  useEffect(() => {
    scoreRef.current
      ?.querySelector('[data-cursor]')
      ?.closest('[role="img"]')
      ?.scrollIntoView?.({ block: mode === 'edit' ? 'nearest' : 'start' })
  }, [cursor, mode])

  const hidden = mode === 'edit' && 'hidden'
  return (
    <div data-mode={mode} className={clsx('grid flex-1 gap-2', ROWS[mode])}>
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
      <section aria-label={t('zones.waterfall')} className={clsx('min-h-0', hidden)}>
        <Stage className="h-full rounded-md">
          <HandLegend className="absolute inset-e-2 top-2" />
        </Stage>
      </section>
      <section ref={setStage} aria-label={t('zones.piano')} className={clsx(hidden)}>
        <Stage className="rounded-md p-2">
          <PianoKeyboard colors={colors} active={NO_KEYS} label={t('zones.keyboard')} />
        </Stage>
      </section>
    </div>
  )
}
