import { Fragment, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import {
  SONG_TEXT_MAX_LENGTH,
  type CreateCoverFromRecordingInput,
  type RecordingSearchResult,
  type SearchRecordingsInput
} from '@shared/domain/song'
import type { IpcError } from '@shared/ipc/errors'
import { NewArrangement } from '../arrangements/NewArrangement'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { DATA_SOURCES } from '../settings/dataSources'
import { AccessibleLabel } from '../ui/AccessibleLabel'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonStyles'
import { Card, ListRow } from '../ui/Card'
import { ExternalLink } from '../ui/ExternalLink'
import { TextField } from '../ui/Field'
import { LightLoader } from '../ui/LightLoader'
import { checkCoverSearch, type CoverFields } from './songForm'
import { Spoken } from './Spoken'
import { useCreateSong } from './useCreateSong'

type SearchState =
  | { status: 'idle' }
  | { status: 'searching'; query: SearchRecordingsInput }
  | { status: 'done'; query: SearchRecordingsInput; recordings: RecordingSearchResult[] }
  | SearchError

/**
 * Búsqueda fallida. `error: null` si el puente rechazó la promesa. Al pulsar
 * "Reintentar" el aviso sigue a la vista con `retrying` mientras se busca de
 * nuevo; `repeated` indica que el último reintento también ha fallado.
 */
interface SearchError {
  status: 'error'
  query: SearchRecordingsInput
  error: IpcError | null
  retrying: boolean
  repeated: boolean
}

/** Error al crear desde un resultado. `SONG_ALREADY_EXISTS` lleva la canción que ya existe. */
type CreateFailure =
  | { kind: 'exists'; error: IpcError<'SONG_ALREADY_EXISTS'>; recording: RecordingSearchResult }
  | { kind: 'error'; error: IpcError | null }

const MUSICBRAINZ = DATA_SOURCES.find((source) => source.id === 'musicBrainz')

export interface CoverSearchProps {
  fields: CoverFields
  onFieldsChange: (fields: CoverFields) => void
  /** Pasa al formulario manual (H-020 CA4) con lo escrito. */
  onManual: () => void
  /** Enfoca el título al montarse (al volver desde el formulario manual). */
  focusOnMount?: boolean
  /** Busca lo que ya está escrito al montarse (llega de Inicio, SONA-55). */
  searchOnMount?: boolean
}

/**
 * Buscar el cover en MusicBrainz (H-020). La búsqueda solo se lanza al enviar
 * el formulario (MusicBrainz admite 1 petición/s), con el título y, si se ha
 * escrito, el artista. Cada resultado muestra título, artista, álbum, año,
 * duración y la aclaración de MusicBrainz (CA1). "Crear cover" crea la canción
 * y abre su ficha (CA2); si ya está en la librería, se ofrece abrir su ficha en
 * su lugar (CA3, sin "otro arreglo" en M1). Sin resultados o con error, se
 * puede "Introducir a mano" (CA4).
 *
 * Accesibilidad: el número de resultados se anuncia en una región viva que
 * está siempre montada; al terminar la búsqueda el foco va al encabezado
 * "Resultados".
 */
export function CoverSearch({
  fields,
  onFieldsChange,
  onManual,
  focusOnMount = false,
  searchOnMount = false
}: CoverSearchProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const errorMessage = useErrorMessage()
  const { submitting, create } = useCreateSong()
  const [search, setSearch] = useState<SearchState>({ status: 'idle' })
  const [submitted, setSubmitted] = useState(false)
  const [creatingMbid, setCreatingMbid] = useState<string | null>(null)
  const [createFailure, setCreateFailure] = useState<CreateFailure | null>(null)
  /** Canciones que han resultado estar ya en la librería al intentar crearlas. */
  const [foundInLibrary, setFoundInLibrary] = useState<Readonly<Record<string, string>>>({})
  const formRef = useRef<HTMLFormElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const artistRef = useRef<HTMLInputElement>(null)
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null)
  const openExistingRef = useRef<HTMLAnchorElement>(null)
  const inFlight = useRef(false)
  const resultsHeadingId = useId()

  const { title, artist } = fields
  const check = checkCoverSearch(fields)
  const titleError = submitted ? check.titleError : null
  const artistError = submitted ? check.artistError : null

  const focusTitleOnMount = useRef(focusOnMount)
  useEffect(() => {
    if (focusTitleOnMount.current) titleRef.current?.focus()
  }, [])

  // Como si se hubiera pulsado "Buscar". `inFlight` evita que StrictMode la repita.
  const submitOnMount = useRef(searchOnMount)
  useEffect(() => {
    if (submitOnMount.current) formRef.current?.requestSubmit()
  }, [])

  // Si la canción ya estaba en la librería, el botón pulsado desaparece: el
  // foco pasa a "Abrir su ficha" del aviso.
  useEffect(() => {
    if (createFailure?.kind === 'exists') openExistingRef.current?.focus()
  }, [createFailure])

  /** Busca `query`. Si es el reintento de `failed`, su aviso sigue montado mientras tanto. */
  async function runSearch(query: SearchRecordingsInput, failed?: SearchError): Promise<void> {
    // Una búsqueda cada vez (MusicBrainz admite 1 petición/s).
    if (inFlight.current) return
    inFlight.current = true
    const isRetry = failed !== undefined
    setSearch(isRetry ? { ...failed, retrying: true } : { status: 'searching', query })
    setCreateFailure(null)
    setFoundInLibrary({})
    let next: SearchState
    try {
      const result = await window.sona.songs.searchRecordings(query)
      next = result.ok
        ? { status: 'done', query, recordings: result.value.recordings }
        : { status: 'error', query, error: result.error, retrying: false, repeated: isRetry }
    } catch (rejection: unknown) {
      // El preload no lanza por errores de la operación (ADR 0008 D5).
      console.error('[ipc] songs:searchRecordings rechazada', rejection)
      next = { status: 'error', query, error: null, retrying: false, repeated: isRetry }
    }
    inFlight.current = false
    setSearch(next)
    // Si el reintento vuelve a fallar, el foco se queda en "Reintentar" (sigue
    // montado) y la región viva anuncia que sigue sin poder buscarse.
    if (!(isRetry && next.status === 'error')) resultsHeadingRef.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    if (check.titleError) {
      titleRef.current?.focus()
      return
    }
    if (check.artistError) {
      artistRef.current?.focus()
      return
    }
    void runSearch(check.query)
  }

  function retry(failed: SearchError): void {
    // El aviso no se desmonta: "Reintentar" pasa a "Cargando…" (ocupado, no
    // desactivado), así que conserva el foco mientras se busca.
    void runSearch(failed.query, failed)
  }

  async function createFrom(recording: RecordingSearchResult): Promise<void> {
    if (submitting) return
    setCreatingMbid(recording.mbid)
    setCreateFailure(null)
    // Exactamente las claves del contrato: sin `disambiguation` ni `existingSongId`.
    const input: CreateCoverFromRecordingInput = {
      mbid: recording.mbid,
      title: recording.title,
      artist: recording.artist,
      album: recording.album,
      year: recording.year,
      durationMs: recording.durationMs
    }
    const failure = await create(() => window.sona.songs.createCoverFromRecording(input))
    // Si ha ido bien, la pantalla ya ha navegado a la ficha.
    if (failure === undefined) return
    setCreatingMbid(null)
    if (failure?.code === 'SONG_ALREADY_EXISTS') {
      const { songId } = failure.details
      setFoundInLibrary((current) => ({ ...current, [recording.mbid]: songId }))
      setCreateFailure({ kind: 'exists', error: failure, recording })
    } else {
      setCreateFailure({ kind: 'error', error: failure })
    }
  }

  const searching = search.status === 'searching'
  const retrying = search.status === 'error' && search.retrying
  const statusText = searchStatusText(search, t)

  return (
    <div className="flex flex-col gap-6">
      <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p className="text-muted">{t('search.intro')}</p>
        <TextField
          ref={titleRef}
          label={t('fields.title.label')}
          value={title}
          onChange={(event) => onFieldsChange({ ...fields, title: event.target.value })}
          error={
            titleError && t(`fields.title.errors.${titleError}`, { max: SONG_TEXT_MAX_LENGTH })
          }
          autoComplete="off"
        />
        <TextField
          ref={artistRef}
          label={t('search.artistLabel')}
          value={artist}
          onChange={(event) => onFieldsChange({ ...fields, artist: event.target.value })}
          error={
            artistError && t(`fields.artist.errors.${artistError}`, { max: SONG_TEXT_MAX_LENGTH })
          }
          autoComplete="off"
        />
        <div className="flex flex-wrap gap-control-gap">
          <Button
            type="submit"
            variant="primary"
            loading={searching}
            disabled={submitting || retrying}
          >
            {t('search.submit')}
          </Button>
          <Button variant="quiet" disabled={submitting} onClick={onManual}>
            {t('cover.manual')}
          </Button>
        </div>
      </form>

      <section aria-labelledby={search.status === 'idle' ? undefined : resultsHeadingId}>
        <div className="flex flex-col gap-3">
          {search.status !== 'idle' && (
            <h2 id={resultsHeadingId} ref={resultsHeadingRef} tabIndex={-1} className="text-xl">
              {t('search.resultsTitle')}
            </h2>
          )}
          {/* Siempre montada, para que los lectores anuncien sus cambios (WCAG 4.1.3). */}
          <p role="status" className={statusText ? 'text-muted' : 'sr-only'}>
            {statusText}
          </p>
          {search.status === 'searching' && <LightLoader variant="wave" className="self-center" />}
          {search.status === 'done' && search.recordings.length === 0 && (
            <div className="flex flex-col items-start gap-3">
              <p>{t('search.emptyHint')}</p>
              <Button onClick={onManual}>{t('cover.manual')}</Button>
            </div>
          )}
          {search.status === 'error' && (
            <Alert
              tone="danger"
              title={t('search.errorTitle')}
              action={
                <div className="flex flex-wrap gap-control-gap">
                  <Button loading={search.retrying} onClick={() => retry(search)}>
                    {errorMessage(search.error).action?.label ?? t('search.submit')}
                  </Button>
                  <Button onClick={onManual}>{t('cover.manual')}</Button>
                </div>
              }
            >
              {errorMessage(search.error).text}
            </Alert>
          )}
          {createFailure?.kind === 'exists' && (
            <Alert
              tone="info"
              live="assertive"
              action={
                <Link
                  ref={openExistingRef}
                  to={paths.song(createFailure.error.details.songId)}
                  className={buttonClasses('secondary')}
                >
                  <AccessibleLabel
                    visible={t('search.open')}
                    spoken={t('search.openName', {
                      title: createFailure.recording.title,
                      artist: createFailure.recording.artist
                    })}
                  />
                </Link>
              }
            >
              {errorMessage(createFailure.error).text}
            </Alert>
          )}
          {createFailure?.kind === 'error' && (
            <Alert tone="danger">{errorMessage(createFailure.error).text}</Alert>
          )}
          {search.status === 'done' && search.recordings.length > 0 && (
            <>
              <Card>
                <ul aria-label={t('search.resultsLabel')}>
                  {search.recordings.map((recording) => (
                    <RecordingRow
                      key={recording.mbid}
                      recording={recording}
                      existingSongId={foundInLibrary[recording.mbid] ?? recording.existingSongId}
                      creating={creatingMbid === recording.mbid}
                      disabled={submitting}
                      onCreate={() => void createFrom(recording)}
                    />
                  ))}
                </ul>
              </Card>
              {MUSICBRAINZ && (
                <p className="text-sm text-muted">
                  {t('search.source')}{' '}
                  <ExternalLink href={MUSICBRAINZ.url}>{MUSICBRAINZ.name}</ExternalLink>
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}

/**
 * Texto de la región viva: buscando (también al reintentar), número de
 * resultados, "sin resultados" o que el reintento ha vuelto a fallar.
 */
function searchStatusText(
  search: SearchState,
  t: ReturnType<typeof useTranslation<'newSong'>>['t']
): string {
  switch (search.status) {
    case 'searching':
      return t('search.searching')
    case 'done':
      return search.recordings.length === 0
        ? t('search.empty', { title: search.query.title })
        : t('search.count', { count: search.recordings.length })
    case 'error':
      // El primer error lo anuncia su propio aviso (`role="alert"`). Al
      // reintentar, el aviso no cambia: lo que se anuncia es este texto.
      if (search.retrying) return t('search.searching')
      return search.repeated ? t('search.stillFailing') : ''
    default:
      return ''
  }
}

interface RecordingRowProps {
  recording: RecordingSearchResult
  /** Canción de la librería con este MBID, o `null`. */
  existingSongId: string | null
  creating: boolean
  disabled: boolean
  onCreate: () => void
}

/**
 * Un resultado: título (encabezado) y artista; debajo, álbum · año · duración
 * y la aclaración de MusicBrainz ("live", "acoustic"…), para distinguir
 * versiones. La acción es "Crear cover" o, si ya está en la librería,
 * "Abrir su ficha" y "Nuevo arreglo" (H-020 CA3).
 */
function RecordingRow({
  recording,
  existingSongId,
  creating,
  disabled,
  onCreate
}: RecordingRowProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const fmt = useFormatters()
  const navigate = useNavigate()
  const descriptionId = useId()
  const names = { title: recording.title, artist: recording.artist }

  const details: { key: string; content: React.ReactNode }[] = []
  if (recording.album) details.push({ key: 'album', content: recording.album })
  if (recording.year !== null) details.push({ key: 'year', content: String(recording.year) })
  if (recording.durationMs !== null) {
    details.push({
      key: 'duration',
      content: (
        <Spoken
          visible={fmt.trackLength(recording.durationMs)}
          spoken={fmt.trackLengthLong(recording.durationMs)}
        />
      )
    })
  }

  const hasMeta = details.length > 0 || recording.disambiguation || existingSongId
  return (
    <ListRow
      primary={
        <>
          <h3 className="font-strong wrap-break-word">{recording.title}</h3>
          <p className="wrap-break-word">{recording.artist}</p>
        </>
      }
      meta={
        hasMeta ? (
          <span id={descriptionId}>
            {details.length > 0 && (
              <span className="block wrap-break-word">
                {details.map((detail, index) => (
                  // Sin envoltorio: el separador queda como texto suelto y entra
                  // tal cual en la descripción accesible del botón.
                  <Fragment key={detail.key}>
                    {index > 0 && ' · '}
                    {detail.content}
                  </Fragment>
                ))}
              </span>
            )}
            {recording.disambiguation && (
              <span className="block wrap-break-word">{recording.disambiguation}</span>
            )}
            {existingSongId && (
              <span className="block font-strong text-text">{t('search.inLibrary')}</span>
            )}
          </span>
        ) : undefined
      }
      actions={
        existingSongId ? (
          <div className="flex flex-wrap gap-control-gap">
            <Link
              to={paths.song(existingSongId)}
              aria-describedby={hasMeta ? descriptionId : undefined}
              className={buttonClasses('secondary')}
            >
              <AccessibleLabel visible={t('search.open')} spoken={t('search.openName', names)} />
            </Link>
            <NewArrangement
              song={{ id: existingSongId, title: recording.title }}
              onCreated={() => void navigate(paths.song(existingSongId))}
            />
          </div>
        ) : (
          <Button
            loading={creating}
            disabled={disabled && !creating}
            aria-describedby={hasMeta ? descriptionId : undefined}
            onClick={onCreate}
          >
            <AccessibleLabel visible={t('search.create')} spoken={t('search.createName', names)} />
          </Button>
        )
      }
    />
  )
}
