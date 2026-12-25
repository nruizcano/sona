import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../../i18n/format'
import type { ScoreDocument } from '@shared/domain/score'
import { composeView } from '@shared/domain/view'
import { usePageTitle } from '../../router/usePageTitle'
import { Score } from '../../score/Score'
import { useMusicFont } from '../../score/useMusicFont'
import { useThemeColors } from '../../theme/colors'
import { Button } from '../../ui/Button'
import { measureTimes, type ScoreTimes } from './measureTimes'
import {
  balladSample,
  caseSamples,
  changesSample,
  DRAFT_ID,
  extremesSample,
  longSample,
  previewSample,
  SAMPLE_CASE_IDS
} from './samples'

const LONG_MEASURES = 100
const longScore = longSample(LONG_MEASURES)
const TIMED_WIDTH = 1100
const TIME_KEYS = ['layoutCold', 'layoutCached', 'drawAll', 'drawSystem'] as const

function Example({
  title,
  text,
  score,
  previewDraftId
}: {
  title: string
  text: string
  score: ScoreDocument
  previewDraftId?: string
}): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const id = useId()
  const view = useMemo(
    () => composeView(score, previewDraftId ? { previewDraftId } : {}),
    [score, previewDraftId]
  )
  const [noteId, setNoteId] = useState<string | null>(null)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      <p>{text}</p>
      <div className="rounded-lg border-thin border-border bg-surface p-4">
        <Score view={view} label={title} onNoteClick={setNoteId} />
        <p role="status" className="text-sm text-muted">
          {noteId ? t('scoreSample.selected', { noteId }) : t('scoreSample.noSelection')}
        </p>
      </div>
    </section>
  )
}

function Timing(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const fmt = useFormatters()
  const colors = useThemeColors().score
  const font = useMusicFont()
  const [times, setTimes] = useState<ScoreTimes | null>(null)
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-2">
      <h2 id={id} className="text-xl">
        {t('scoreSample.times.title')}
      </h2>
      <p>{t('scoreSample.times.text', { count: LONG_MEASURES })}</p>
      <Button
        disabled={font !== 'ready'}
        onClick={() => setTimes(measureTimes(composeView(longScore), TIMED_WIDTH, colors))}
      >
        {t('scoreSample.times.measure')}
      </Button>
      <div role="status">
        {times ? (
          <ul>
            {TIME_KEYS.map((key) => (
              <li key={key}>
                {t(`scoreSample.times.${key}`, { ms: fmt.number(Math.round(times[key])) })}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}

/**
 * Partituras de muestra (SONA-12 y SONA-11). **Solo en desarrollo**, en su propia
 * ruta: así la página de muestra no carga VexFlow.
 */
export function ScoreSample(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  usePageTitle(t('scoreSample.title'))
  return (
    <div className="flex flex-col gap-8 bg-gradient-surface p-6">
      <header className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-2xl">
          {t('scoreSample.title')}
        </h1>
        <p className="text-muted">{t('scoreSample.intro')}</p>
      </header>
      <Example
        title={t('scoreSample.ballad.title')}
        text={t('scoreSample.ballad.text')}
        score={balladSample}
      />
      <Example
        title={t('scoreSample.preview.title')}
        text={t('scoreSample.preview.text')}
        score={previewSample}
        previewDraftId={DRAFT_ID}
      />
      {SAMPLE_CASE_IDS.map((id) => (
        <Example
          key={id}
          title={t(`scoreSample.${id}.title`)}
          text={t(`scoreSample.${id}.text`)}
          score={caseSamples[id]}
        />
      ))}
      <Example
        title={t('scoreSample.changes.title')}
        text={t('scoreSample.changes.text')}
        score={changesSample}
      />
      <Example
        title={t('scoreSample.extremes.title')}
        text={t('scoreSample.extremes.text')}
        score={extremesSample}
      />
      <Timing />
      <Example
        title={t('scoreSample.long.title')}
        text={t('scoreSample.long.text', { count: LONG_MEASURES })}
        score={longScore}
      />
    </div>
  )
}
