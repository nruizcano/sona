import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { SongIdInputSchema } from '@shared/domain/song'
import { AI_GENERATION_FIELDS, missingMusicalFacts, type SongSheet } from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import { DeleteSong } from '../songs/DeleteSong'
import { SheetAnnouncerContext, useSheetAnnouncer } from '../songs/sheetAnnouncer'
import { SheetSections } from '../songs/SheetSections'
import { SongHeaderEditor } from '../songs/SongHeaderEditor'
import { SheetAiBar, SongAiCostLine } from '../songs/SheetAiActions'
import { useMusicalFactList } from '../songs/useMusicalFactList'
import { SheetAiProvider } from '../songs/SheetAiProvider'
import { describeAiChanges, notFoundWithChords, type AiChange } from '../songs/sheetAiState'
import { describeSheetChange, httpsUrl, isOffline } from '../songs/sheetState'
import { songFromLocationState } from '../songs/songLocationState'
import { Spoken } from '../songs/Spoken'
import {
  selectSheetEntry,
  songSheetStore,
  useSongSheets,
  type SheetEntry
} from '../stores/songSheetStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ExternalLink } from '../ui/ExternalLink'
import { Pencil, RefreshCw, X } from '../ui/icons'
import { LightLoader } from '../ui/LightLoader'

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
 * duración y el enlace a la grabación de MusicBrainz si la hay. Rotulado como
 * "Grabación en MusicBrainz": tras corregir el título ya no es su fuente.
 */
function SongHeader({
  song,
  children
}: {
  song: HeaderSong
  /** Acción tras los datos (el botón "Editar"). */
  children?: React.ReactNode
}): React.JSX.Element {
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
      {children}
    </div>
  )
}

/**
 * Cabecera con "Borrar canción" (SONA-50) y "Editar" (SONA-36, H-032 CA1): el formulario sustituye a los
 * datos en su sitio, bajo el `<h1>` (que no cambia de elemento). El foco va
 * al título al abrir y vuelve a "Editar" al guardar o cancelar.
 */
function EditableSongHeader({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { song } = sheet
  const { t } = useTranslation('song')
  const announce = useSheetAnnouncer()
  const [editing, setEditing] = useState(false)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const focusEditButton = useRef(false)

  useEffect(() => {
    if (focusEditButton.current && editButtonRef.current) {
      focusEditButton.current = false
      editButtonRef.current.focus()
    }
  })

  if (editing) {
    return (
      <div className="-mt-2">
        <SongHeaderEditor
          song={song}
          onClose={(saved) => {
            focusEditButton.current = true
            setEditing(false)
            if (!saved) return
            // Si hay que volver a consultar las fuentes, se dice también (el aviso no se anuncia solo).
            const { suggestRefetch } = selectSheetEntry(song.id)(songSheetStore.getState())
            announce(
              suggestRefetch
                ? `${t('announce.headerSaved')} ${t('header.refetchSuggestion')}`
                : t('announce.headerSaved')
            )
          }}
        />
      </div>
    )
  }
  return (
    <SongHeader song={song}>
      <div className="flex flex-wrap gap-control-gap">
        <Button ref={editButtonRef} variant="quiet" icon={Pencil} onClick={() => setEditing(true)}>
          {/* Se ve "Editar"; se oye qué se edita (contiene lo visible, WCAG 2.5.3). */}
          <span aria-hidden="true">{t('header.edit')}</span>
          <span className="sr-only">
            {t(song.kind === 'cover' ? 'header.editName.cover' : 'header.editName.original')}
          </span>
        </Button>
        <DeleteSong sheet={sheet} />
      </div>
    </SongHeader>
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
      {busy && <LightLoader variant="wave" className="self-center" />}
      {entry.factsError !== undefined && !busy && (
        <Alert
          tone="danger"
          title={t('fetch.error')}
          action={<Button onClick={refetch}>{t('fetch.retry')}</Button>}
        >
          {errorMessage(entry.factsError).text}
        </Alert>
      )}
      {entry.suggestRefetch && !busy && (
        <Alert
          tone="info"
          live="off"
          action={<Button onClick={refetch}>{t('fetch.refetch')}</Button>}
        >
          {t('header.refetchSuggestion')}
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
 * Secciones de la ficha. En un cover, con lo que se puede pedir a la IA y su
 * coste (SONA-38); una composición propia no pregunta nada a la IA.
 */
function SheetBody({ sheet, entry }: { sheet: SongSheet; entry: SheetEntry }): React.JSX.Element {
  const { song, fields } = sheet
  if (song.kind !== 'cover') return <SheetSections key={song.id} sheet={sheet} />
  return (
    <SheetAiProvider sheet={sheet} entry={entry}>
      <SheetAiBar
        canFill={song.mbid === null}
        hasValues={AI_GENERATION_FIELDS.fill.some((field) => fields[field].length > 0)}
      />
      <SheetSections key={song.id} sheet={sheet} />
      <SongAiCostLine songId={song.id} />
    </SheetAiProvider>
  )
}

/**
 * Texto de la región viva de la ficha: se anuncia cuando una sección recibe
 * datos, cuando termina la consulta y cuando empieza o acaba una generación con
 * IA, no con cada evento (sin saturar). Se calcula durante el render,
 * comparando con el estado anterior: así también se anuncia lo que se pidió
 * antes de salir de la ficha y volver.
 */
function useSheetAnnouncement(
  entry: SheetEntry
): [message: string, announce: (message: string) => void] {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const errorMessage = useErrorMessage()
  const factList = useMusicalFactList()
  const [previousEntry, setPreviousEntry] = useState(entry)
  const [message, setMessage] = useState('')

  function aiText(change: AiChange): string {
    switch (change.status) {
      case 'started':
        return t(`announce.aiStarted.${change.kind}`)
      case 'done': {
        const done = t(`announce.aiDone.${change.kind}`)
        const sheet = entry.view.status === 'ready' ? entry.view.sheet : null
        if (change.kind === 'chords' && sheet) {
          const notFound = notFoundWithChords(sheet).map((field) => t(`ai.notFound.${field}`))
          return [done, ...notFound].join(' ')
        }
        const missing = change.kind === 'facts' && sheet ? missingMusicalFacts(sheet) : []
        return missing.length > 0
          ? `${done} ${t('ai.factsNotFound', { fields: factList(missing) })}`
          : done
      }
      case 'ended':
        return t('announce.aiEnded')
      case 'failed': {
        const title = t(`ai.failed.${change.kind}`)
        // La falta de saldo ya la anuncia su propio aviso (`AiPausedNotice`).
        return change.error?.code === 'CREDIT_EXHAUSTED'
          ? title
          : `${title} ${errorMessage(change.error).text}`
      }
    }
  }

  if (entry !== previousEntry) {
    setPreviousEntry(entry)
    const previous = previousEntry.view.status === 'ready' ? previousEntry.view.sheet : null
    const sheet = entry.view.status === 'ready' ? entry.view.sheet : null
    const same = previous !== null && sheet !== null && previous.song.id === sheet.song.id
    const change = same ? describeSheetChange(previous, sheet) : null
    const parts = same ? describeAiChanges(previousEntry, entry).map(aiText) : []
    if (change) {
      if (change.arrived.length > 0) {
        const sections = fmt.list(change.arrived.map((section) => t(`sections.${section}`)))
        parts.push(t('announce.arrived', { sections }))
      }
      if (change.finished) {
        parts.push(
          change.failures > 0 ? t('announce.finishedWithFailures') : t('announce.finished')
        )
      }
    }
    if (parts.length > 0) setMessage(parts.join(' '))
  }
  return [message, setMessage]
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
 *
 * Se ve junto a la lista de Mi librería (`LibraryLayout`, SONA-54), con "Cerrar
 * ficha" en la cabecera.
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
  const navigate = useNavigate()

  useEffect(() => (valid ? open(songId) : undefined), [open, songId, valid])

  const view = valid ? entry.view : { status: 'notFound' as const }
  const [announcement, setAnnouncement] = useSheetAnnouncement(entry)
  const announce = useCallback((message: string) => setAnnouncement(message), [setAnnouncement])

  function retry(): void {
    titleRef.current?.focus()
    void load(songId)
  }

  // La lista está al lado (o debajo, si no caben las dos): cerrar vuelve a ella.
  const close = (
    <Button icon={X} onClick={() => void navigate(paths.library())}>
      {t('close')}
    </Button>
  )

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
          actions={close}
          className="wrap-break-word"
        >
          {preview && <SongHeader song={preview} />}
          <p className="text-muted">{t('loadingSheet')}</p>
          {liveRegion}
        </Page>
      )
    case 'ready':
      return (
        <Page
          title={view.sheet.song.title}
          titleRef={titleRef}
          actions={close}
          className="wrap-break-word"
        >
          <SheetAnnouncerContext value={announce}>
            <EditableSongHeader sheet={view.sheet} />
            <SourceFetchBar sheet={view.sheet} entry={entry} />
            <SheetBody sheet={view.sheet} entry={entry} />
          </SheetAnnouncerContext>
          {liveRegion}
        </Page>
      )
    case 'notFound':
      return (
        <Page title={t('notFound.title')} titleRef={titleRef} actions={close}>
          <p>{t('notFound.text')}</p>
          <LibraryLink />
        </Page>
      )
    case 'error':
      return (
        <Page title={t('error.title')} titleRef={titleRef} actions={close}>
          <Alert tone="danger" action={<Button onClick={retry}>{t('error.retry')}</Button>}>
            {errorMessage(view.error).text}
          </Alert>
          <LibraryLink />
        </Page>
      )
  }
}
