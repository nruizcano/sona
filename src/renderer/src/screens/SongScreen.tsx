import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import type { SongSummary } from '@shared/domain/song'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import { songFromLocationState } from '../songs/songLocationState'
import { beatUnitOf } from '../songs/songFacts'
import { useSong } from '../songs/useSong'
import { Alert } from '../ui/Alert'
import { Card } from '../ui/Card'

/** Texto visible y su lectura para lectores de pantalla (forma larga, `terminologia.md` §1). */
interface SpokenText {
  visible: string
  spoken: string
}

function Spoken({ visible, spoken }: SpokenText): React.JSX.Element {
  if (visible === spoken) return <>{visible}</>
  return (
    <>
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}

function LibraryLink(): React.JSX.Element {
  const { t } = useTranslation('song')
  return (
    <p>
      <Link to={paths.library()} className="text-accent underline">
        {t('backToLibrary')}
      </Link>
    </p>
  )
}

/**
 * Datos musicales de la ficha mínima: tonalidad, compás y tempo de una
 * composición. El tempo se escribe como en la partitura ("♩ = 90"; "♩. = 90"
 * en compases compuestos) y se lee en texto ("negra = 90").
 */
function MusicalData({ song }: { song: SongSummary }): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const headingId = useId()
  const { key, timeSignature, tempo } = song

  const rows: { label: string; value: SpokenText }[] = []
  if (key)
    rows.push({ label: t('key'), value: { visible: fmt.key(key), spoken: fmt.key(key, 'long') } })
  if (timeSignature) {
    const text = `${timeSignature.beats}/${timeSignature.beatType}`
    rows.push({ label: t('timeSignature'), value: { visible: text, spoken: text } })
  }
  if (tempo) {
    // Sin compás no se sabe el pulso: se supone la negra.
    const beatUnit = timeSignature
      ? beatUnitOf(timeSignature)
      : { base: 4 as const, dots: 0 as const }
    rows.push({
      label: t('tempo'),
      value: {
        visible: fmt.tempo({ bpm: tempo.bpm, beatUnit }, 'score'),
        spoken: fmt.tempo({ bpm: tempo.bpm, beatUnit }, 'text')
      }
    })
  }
  if (rows.length === 0) return null

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-lg">
        {t('musicalData')}
      </h2>
      <Card>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          {rows.map(({ label, value }) => (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd>
                <Spoken {...value} />
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </section>
  )
}

/** Cuerpo de la ficha: artista (o "Composición propia") y datos musicales. */
function SongDetails({ song }: { song: SongSummary }): React.JSX.Element {
  const { t } = useTranslation('song')
  const hasData = song.key !== null || song.timeSignature !== null || song.tempo !== null
  return (
    <>
      <p className="-mt-4 text-lg text-muted">{song.artist ?? t('original')}</p>
      {hasData ? <MusicalData song={song} /> : <p>{t('pending')}</p>}
    </>
  )
}

/**
 * P3 Ficha de canción, versión mínima de solo lectura (SONA-24): título,
 * artista (o "Composición propia") y, en las composiciones, tonalidad, compás
 * y tempo. La ficha completa llega con SONA-35.
 *
 * El `<h1>` está desde el principio, también mientras carga (ADR 0015 D5), y
 * es siempre el mismo elemento (un solo `Page`): si tiene el foco al terminar
 * de cargar, no lo pierde.
 */
export function SongScreen(): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const { songId = '' } = useParams()
  // `location.state` es `any` en React Router: se valida antes de usarlo.
  const locationState: unknown = useLocation().state
  const view = useSong(songId, songFromLocationState(locationState, songId))

  switch (view.status) {
    case 'loading':
      return <Page title={t('loadingTitle')} />
    case 'ready':
      return (
        <Page title={view.song.title} className="wrap-break-word">
          <SongDetails song={view.song} />
        </Page>
      )
    case 'notFound':
      return (
        <Page title={t('notFound.title')}>
          <p>{t('notFound.text')}</p>
          <LibraryLink />
        </Page>
      )
    case 'error':
      return (
        <Page title={t('error.title')}>
          <Alert tone="danger">{errorMessage(view.error).text}</Alert>
          <LibraryLink />
        </Page>
      )
  }
}
