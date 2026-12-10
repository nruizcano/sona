import { Fragment, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router'
import { SongIdInputSchema } from '@shared/domain/song'
import type { SongSheet } from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import { SheetSections } from '../songs/SheetSections'
import { describeSheetChange, httpsUrl, isOffline } from '../songs/sheetState'
import { songFromLocationState } from '../songs/songLocationState'
import { Spoken } from '../songs/Spoken'
import { selectSheetEntry, useSongSheets, type SheetEntry } from '../stores/songSheetStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ExternalLink } from '../ui/ExternalLink'
import { RefreshCw } from '../ui/icons'

/** Los ids de canción son UUID (ADR 0002): con otra cosa no se pregunta a `main`. */
function isSongId(songId: string): boolean {
  return SongIdInputSchema.safeParse({ id: songId }).success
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

interface HeaderSong {
  artist: string | null
  album?: string | null
  year?: number | null
  durationMs?: number | null
  musicBrainzUrl?: string | null
}

/**
 * Cabecera (P3): artista (o "Composición propia"); debajo, álbum · año ·
 * duración y el enlace a la grabación de MusicBrainz si la hay.
 */
function SongHeader({ song }: { song: HeaderSong }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const details: { key: string; content: React.ReactNode }[] = []
  if (song.album) details.push({ key: 'album', content: song.album })
  if (song.year != null) details.push({ key: 'year', content: String(song.year) })
  if (song.durationMs != null) {
    details.push({
      key: 'duration',
      content: (
        <Spoken
          visible={fmt.trackLength(song.durationMs)}
          spoken={fmt.trackLengthLong(song.durationMs)}
        />
      )
    })
  }
  const musicBrainz = httpsUrl(song.musicBrainzUrl ?? null)
  return (
    <div className="-mt-4 flex flex-col gap-1">
      <p className="text-lg text-muted">{song.artist ?? t('original')}</p>
      {details.length > 0 && (
        <p>
          {details.map((detail, index) => (
            // Sin envoltorio: el separador queda como texto suelto.
            <Fragment key={detail.key}>
              {index > 0 && ' · '}
              {detail.content}
            </Fragment>
          ))}
        </p>
      )}
      {musicBrainz && (
        <p>
          <ExternalLink href={musicBrainz}>{t('header.musicBrainz')}</ExternalLink>
        </p>
      )}
    </div>
  )
}

/**
 * Estado de la consulta a las fuentes de un cover y "Volver a consultar las
 * fuentes" (solo a petición: H-035 CA3). El botón no desaparece mientras
 * consulta (muestra "Cargando…" y no hace nada), para no perder el foco.
 */
function SourceFetchBar({ sheet, entry }: { sheet: SongSheet; entry: SheetEntry }) {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const errorMessage = useErrorMessage()
  const fetchFacts = useSongSheets((state) => state.fetchFacts)
  const { sourceFetch } = sheet
  if (sourceFetch.status === 'notApplicable') return null

  const busy = sourceFetch.status === 'fetching' || entry.requestingFacts
  const refetch = () => {
    if (!busy) void fetchFacts(sheet.song.id)
  }

  let text: string
  if (busy) text = t('fetch.fetching')
  else if (sourceFetch.status === 'done')
    text = t('fetch.done', { date: fmt.dateTime(sourceFetch.completedAt) })
  else text = t('fetch.never')

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-muted">{text}</p>
        {(sourceFetch.status !== 'never' || busy) && (
          <Button
            icon={RefreshCw}
            loading={busy}
            aria-disabled={busy || undefined}
            onClick={refetch}
          >
            {t('fetch.refetch')}
          </Button>
        )}
      </div>
      {entry.factsError !== undefined && !busy && (
        <Alert
          tone="danger"
          title={t('fetch.error')}
          action={<Button onClick={refetch}>{t('fetch.retry')}</Button>}
        >
          {errorMessage(entry.factsError).text}
        </Alert>
      )}
      {!busy && isOffline(sourceFetch) && (
        <Alert tone="info" live="off">
          {t('fetch.offline')}
        </Alert>
      )}
    </div>
  )
}

/**
 * Texto de la región viva de la ficha: se anuncia cuando una sección recibe
 * datos o cuando termina la consulta, no con cada evento (sin saturar). Se
 * calcula durante el render, comparando con la ficha anterior.
 */
function useSheetAnnouncement(sheet: SongSheet | null): string {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const [previous, setPrevious] = useState(sheet)
  const [message, setMessage] = useState('')
  if (sheet !== previous) {
    setPrevious(sheet)
    const change =
      previous && sheet && previous.song.id === sheet.song.id
        ? describeSheetChange(previous, sheet)
        : null
    if (change) {
      const parts: string[] = []
      if (change.arrived.length > 0) {
        const sections = fmt.list(change.arrived.map((section) => t(`sections.${section}`)))
        parts.push(t('announce.arrived', { sections }))
      }
      if (change.finished) {
        parts.push(
          change.failures > 0 ? t('announce.finishedWithFailures') : t('announce.finished')
        )
      }
      setMessage(parts.join(' '))
    }
  }
  return message
}

/**
 * P3 Ficha de canción (SONA-35, H-030 y H-031): cabecera y todas las
 * secciones (siempre visibles, con su estado), con la procedencia de cada
 * dato y la elección entre valores que no coinciden. Lee lo guardado
 * (funciona sin conexión) y, si es un cover cuyas fuentes nunca se han
 * consultado, las consulta al abrirla (`songSheetStore`).
 *
 * El `<h1>` está desde el principio y es siempre el mismo elemento (un solo
 * `Page`, ADR 0015 D5). La canción recién creada (estado de navegación) se
 * pinta al instante mientras llega la ficha.
 */
export function SongScreen(): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const { songId = '' } = useParams()
  const valid = isSongId(songId)
  // `location.state` es `any` en React Router: se valida antes de usarlo.
  const locationState: unknown = useLocation().state
  const preview = songFromLocationState(locationState, songId)
  const entry = useSongSheets(selectSheetEntry(songId))
  const open = useSongSheets((state) => state.open)
  const load = useSongSheets((state) => state.load)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => (valid ? open(songId) : undefined), [open, songId, valid])

  const view = valid ? entry.view : { status: 'notFound' as const }
  const sheet = view.status === 'ready' ? view.sheet : null
  const announcement = useSheetAnnouncement(sheet)

  function retry(): void {
    titleRef.current?.focus()
    void load(songId)
  }

  // Una sola región viva, montada desde el principio (si no, no se anuncia).
  const liveRegion = (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  )

  switch (view.status) {
    case 'loading':
      return (
        <Page
          title={preview?.title ?? t('loadingTitle')}
          titleRef={titleRef}
          className="wrap-break-word"
        >
          {preview && <SongHeader song={preview} />}
          <p className="text-muted">{t('loadingSheet')}</p>
          {liveRegion}
        </Page>
      )
    case 'ready':
      return (
        <Page title={view.sheet.song.title} titleRef={titleRef} className="wrap-break-word">
          <SongHeader song={view.sheet.song} />
          <SourceFetchBar sheet={view.sheet} entry={entry} />
          <SheetSections sheet={view.sheet} />
          {liveRegion}
        </Page>
      )
    case 'notFound':
      return (
        <Page title={t('notFound.title')} titleRef={titleRef}>
          <p>{t('notFound.text')}</p>
          <LibraryLink />
        </Page>
      )
    case 'error':
      return (
        <Page title={t('error.title')} titleRef={titleRef}>
          <Alert tone="danger" action={<Button onClick={retry}>{t('error.retry')}</Button>}>
            {errorMessage(view.error).text}
          </Alert>
          <LibraryLink />
        </Page>
      )
  }
}
