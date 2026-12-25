import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import type { Library } from '@shared/domain/library'
import { LibraryFilterBar } from '../library/LibraryFilterBar'
import {
  clearedFilters,
  effectiveKeyFilter,
  filterLibrary,
  libraryKeyOptions
} from '../library/libraryFilters'
import { deletedTitleFrom } from '../library/libraryLocationState'
import { LibrarySongItem } from '../library/LibrarySongItem'
import { useErrorMessage } from '../lib/errorMessages'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import { SheetAnnouncerContext } from '../songs/sheetAnnouncer'
import { useLibraryFilters } from '../stores/libraryFiltersStore'
import { useSongs } from '../stores/songsStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonStyles'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Plus } from '../ui/icons'

export interface LibraryScreenProps {
  /** Canción cuya ficha está abierta al lado (SONA-54), si la hay. */
  openSongId?: string
  /** Canción a la que vuelve el foco al cerrar su ficha. */
  returnFocusTo?: string
}

/** Enlace con aspecto de botón principal a P2 Nueva canción. */
function NewSongLink({ children }: { children: string }): React.JSX.Element {
  return (
    <Link to={paths.newSong()} className={buttonClasses('primary')}>
      <Icon icon={Plus} />
      {children}
    </Link>
  )
}

/** Librería vacía (H-010 CA5): bienvenida y "Crea tu primera canción". */
function EmptyLibrary(): React.JSX.Element {
  const { t } = useTranslation('library')
  return (
    <Card className="flex flex-col items-start gap-3">
      <p className="font-strong">{t('empty.welcome')}</p>
      <p>{t('empty.text')}</p>
      <NewSongLink>{t('empty.action')}</NewSongLink>
    </Card>
  )
}

/** Retardo del anuncio de resultados: se anuncia al dejar de escribir, no a cada tecla. */
const RESULTS_ANNOUNCE_DELAY_MS = 500

/**
 * Lista con búsqueda, filtros y orden (SONA-26, H-011). Filtra en el renderer
 * la librería entera que llega de `main`; los filtros viven en un *store* de
 * sesión (CA4) y se conservan al volver a la pantalla.
 *
 * El número de canciones se ve y se anuncia en una región viva educada
 * (`role="status"`, siempre montada) con un pequeño retardo, para no
 * interrumpir al lector de pantalla a cada tecla. Sin resultados (CA3),
 * "Limpiar filtros" deja la búsqueda y los filtros (no el orden) como estaban y
 * lleva el foco a la búsqueda.
 */
function FilteredSongList({
  library,
  openSongId,
  returnFocusTo
}: { library: Library } & LibraryScreenProps): React.JSX.Element {
  const { t } = useTranslation('library')
  const filters = useLibraryFilters((state) => state.filters)
  const update = useLibraryFilters((state) => state.update)
  const searchRef = useRef<HTMLInputElement>(null)
  const [announcement, setAnnouncement] = useState('')

  const keyOptions = useMemo(() => libraryKeyOptions(library), [library])
  const keyFilter = effectiveKeyFilter(filters, keyOptions)
  const songs = useMemo(
    () => filterLibrary(library, { ...filters, key: keyFilter }),
    [library, filters, keyFilter]
  )
  const announcedCount = useDebouncedValue(songs.length, RESULTS_ANNOUNCE_DELAY_MS)

  function clearFilters(): void {
    update(clearedFilters(filters))
    searchRef.current?.focus()
  }

  return (
    <div className="flex flex-col gap-6">
      <LibraryFilterBar
        filters={filters}
        keyFilter={keyFilter}
        keyOptions={keyOptions}
        onChange={update}
        searchRef={searchRef}
      />
      <p role="status" className="text-muted">
        {announcedCount === 0 ? t('noResults.title') : t('results', { count: announcedCount })}
      </p>
      {/* Lo que se hace con los arreglos: crear, renombrar, duplicar y borrar (SONA-27). */}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {songs.length > 0 ? (
        // Con "Última edición", el orden llega hecho de `main` (H-010 CA4).
        <SheetAnnouncerContext value={setAnnouncement}>
          <ul aria-label={t('songsLabel')} className="flex flex-col gap-4">
            {songs.map(({ song, arrangements, hiddenArrangements }) => (
              <LibrarySongItem
                key={song.id}
                song={song}
                arrangements={arrangements}
                hiddenArrangements={hiddenArrangements}
                nested={openSongId !== undefined}
                selected={song.id === openSongId}
                routeFocus={song.id === returnFocusTo}
              />
            ))}
          </ul>
        </SheetAnnouncerContext>
      ) : (
        <Card className="flex flex-col items-start gap-3">
          <p>{t('noResults.text')}</p>
          <Button onClick={clearFilters}>{t('noResults.clear')}</Button>
        </Card>
      )}
    </div>
  )
}

/** Espera antes de llenar la región viva: si se monta ya con texto, no se anuncia. */
const DELETED_NOTICE_DELAY_MS = 100

/**
 * Aviso de que se acaba de borrar una canción (SONA-50), con el título que llega
 * por el estado de navegación. Se borra del historial al leerlo: al volver a la
 * librería más tarde no sale otra vez. También se quita al abrir otra ficha.
 */
function DeletedNotice({ dismissed }: { dismissed: boolean }): React.JSX.Element | null {
  const { t } = useTranslation('library')
  const { pathname, state } = useLocation() as { pathname: string; state: unknown }
  const navigate = useNavigate()
  const [title, setTitle] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  // La librería sigue montada mientras se borra desde la ficha (SONA-54): el
  // título llega con la navegación, no al montarse.
  const incoming = deletedTitleFrom(state)
  if (incoming !== null && incoming !== title) {
    setTitle(incoming)
    setVisible(false)
  } else if (dismissed && title !== null) {
    setTitle(null)
    setVisible(false)
  }

  useEffect(() => {
    if (deletedTitleFrom(state) !== null) void navigate(pathname, { replace: true, state: null })
  }, [navigate, pathname, state])

  useEffect(() => {
    if (title === null) return
    const timer = setTimeout(() => setVisible(true), DELETED_NOTICE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [title])

  if (title === null) return null
  return (
    <div role="status">
      {visible && (
        <Alert tone="success" live="off" className="wrap-break-word">
          {t('deleted', { title })}
        </Alert>
      )}
    </div>
  )
}

/**
 * P1 Mi librería (SONA-25, H-010): canciones agrupadas con sus arreglos,
 * ordenadas por última edición, con búsqueda, filtros y orden (SONA-26, H-011).
 * Vacía, solo la bienvenida: sin canciones, los filtros no aportan nada.
 *
 * El `<h1>` está desde el principio y es siempre el mismo elemento (un solo
 * `Page`, ADR 0015 D5). Al reintentar tras un error, el foco vuelve al `<h1>`
 * para no perderse cuando desaparece el botón.
 */
export function LibraryScreen({
  openSongId,
  returnFocusTo
}: LibraryScreenProps): React.JSX.Element {
  const { t } = useTranslation('library')
  const errorMessage = useErrorMessage()
  const view = useSongs((state) => state.library)
  const load = useSongs((state) => state.load)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // `main` es la fuente de verdad: al entrar se pide la librería otra vez.
  useEffect(() => {
    void load()
  }, [load])

  const hasSongs = view.status === 'ready' && view.library.songs.length > 0

  function retry(): void {
    titleRef.current?.focus()
    void load()
  }

  let content: React.ReactNode
  switch (view.status) {
    case 'loading':
      content = (
        <p role="status" className="text-muted">
          {t('loading')}
        </p>
      )
      break
    case 'error':
      content = (
        <Alert
          tone="danger"
          title={t('error.title')}
          action={<Button onClick={retry}>{t('error.retry')}</Button>}
        >
          {errorMessage(view.error).text}
        </Alert>
      )
      break
    case 'ready':
      content = hasSongs ? (
        <FilteredSongList
          library={view.library}
          openSongId={openSongId}
          returnFocusTo={returnFocusTo}
        />
      ) : (
        <EmptyLibrary />
      )
      break
  }

  return (
    <Page
      title={t('title')}
      titleRef={titleRef}
      secondary={openSongId !== undefined}
      actions={hasSongs ? <NewSongLink>{t('newSong')}</NewSongLink> : undefined}
    >
      <DeletedNotice dismissed={openSongId !== undefined} />
      {content}
    </Page>
  )
}
