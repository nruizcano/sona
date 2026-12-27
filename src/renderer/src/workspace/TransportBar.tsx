import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScoreDocument } from '@shared/domain/score'
import { hasNotes, type ScoreView } from '@shared/domain/view'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { AccessibleLabel } from '../ui/AccessibleLabel'
import { useEditorUi } from '../stores/editorUiStore'
import { Button } from '../ui/Button'
import { ChevronLeft, ChevronRight } from '../ui/icons'
import { HistoryButtons } from './HistoryButtons'
import { PlaybackControls } from './PlaybackControls'

/**
 * Barra de transporte: dónde está el cursor y qué compás y tempo rigen ahí. Sus
 * controles van un tamaño por encima del elegido, porque se usan desde el piano
 * (ADR 0014 D6). Grabar y el metrónomo se suman con sus tickets.
 */
export function TransportBar({
  document,
  view
}: {
  document: ScoreDocument
  view: ScoreView
}): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const music = useMusicFormatter()
  const cursor = useEditorUi((state) => state.cursorMeasureId)
  const setCursor = useEditorUi((state) => state.setCursor)
  const [announcement, setAnnouncement] = useState('')

  const { measures } = view
  const index = Math.max(
    0,
    measures.findIndex(({ id }) => id === cursor)
  )
  const measure = measures[index]!
  const { time, tempo } = measure.context
  const last = measures.at(-1)!.number

  const step = (offset: -1 | 1): void => {
    const target = measures[index + offset]
    if (!target) return
    setCursor(target.id)
    setAnnouncement(t('transport.position', { bar: target.number, last }))
  }

  return (
    <div
      role="group"
      aria-label={t('transport.label')}
      data-controls="larger"
      className="flex flex-wrap items-center gap-x-6 gap-y-2 text-lg"
    >
      <div className="flex items-center gap-control-gap">
        {/* `aria-disabled` y no `disabled`: al llegar al final no se pierde el foco. */}
        <Button
          iconOnly
          icon={ChevronLeft}
          label={t('transport.previousBar')}
          aria-disabled={index === 0}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          onClick={() => step(-1)}
        />
        <p className="font-strong tabular-nums">
          {t('transport.position', { bar: measure.number, last })}
        </p>
        <Button
          iconOnly
          icon={ChevronRight}
          label={t('transport.nextBar')}
          aria-disabled={index === measures.length - 1}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          onClick={() => step(1)}
        />
      </div>
      <p>
        <AccessibleLabel
          visible={`${time.beats}/${time.beatType}`}
          spoken={t('transport.time', { beats: time.beats, beatType: time.beatType })}
        />
      </p>
      <p className="music-text">
        <AccessibleLabel
          visible={music.tempo(tempo, 'score')}
          spoken={t('transport.tempo', { tempo: music.tempo(tempo, 'text') })}
        />
      </p>
      <PlaybackControls document={document} empty={!hasNotes(view)} />
      <HistoryButtons />
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
