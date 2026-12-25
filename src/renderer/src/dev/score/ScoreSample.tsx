import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../../i18n/format'
import { usePageTitle } from '../../router/usePageTitle'
import { useThemeColors } from '../../theme/colors'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { measureTimes, type ScoreTimes } from './measureTimes'
import { loadMusicFont } from './musicFont'
import { ScoreView } from './ScoreView'
import { balladSample, caseSamples, compoundSample, longSample, SAMPLE_CASE_IDS } from './samples'
import type { SampleScore } from './sampleScore'

const LONG_MEASURES = 100
const TIMED_WIDTH = 1100
const TIME_KEYS = ['layoutCold', 'layoutCached', 'drawAll', 'drawSystem'] as const

function Example({
  title,
  text,
  score,
  previewMeasureId
}: {
  title: string
  text: string
  score: SampleScore
  previewMeasureId?: string
}): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const id = useId()
  const [noteId, setNoteId] = useState<string | null>(null)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      <p>{text}</p>
      <div className="rounded-lg border-thin border-border bg-surface p-4">
        <ScoreView
          score={score}
          label={title}
          previewMeasureId={previewMeasureId}
          onSelect={setNoteId}
        />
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
  const [times, setTimes] = useState<ScoreTimes | null>(null)
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-2">
      <h2 id={id} className="text-xl">
        {t('scoreSample.times.title')}
      </h2>
      <p>{t('scoreSample.times.text', { count: LONG_MEASURES })}</p>
      <Button
        onClick={() => setTimes(measureTimes(longSample(LONG_MEASURES), TIMED_WIDTH, colors))}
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
 * Página de la prueba de VexFlow (SONA-12, ADR 0003 D5). **Solo en
 * desarrollo**, en su propia ruta: así la página de muestra no carga VexFlow.
 */
export function ScoreSample(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  usePageTitle(t('scoreSample.title'))
  const [font, setFont] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    loadMusicFont().then(
      () => active && setFont('ready'),
      () => active && setFont('failed')
    )
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex flex-col gap-8 bg-gradient-surface p-6">
      <header className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-2xl">
          {t('scoreSample.title')}
        </h1>
        <p className="text-muted">{t('scoreSample.intro')}</p>
      </header>
      {font === 'failed' ? <Alert tone="danger">{t('scoreSample.fontError')}</Alert> : null}
      {font === 'ready' ? (
        <>
          <Example
            title={t('scoreSample.ballad.title')}
            text={t('scoreSample.ballad.text')}
            score={balladSample}
            previewMeasureId="m3"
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
            title={t('scoreSample.compound.title')}
            text={t('scoreSample.compound.text')}
            score={compoundSample}
          />
          <Timing />
        </>
      ) : null}
    </div>
  )
}
