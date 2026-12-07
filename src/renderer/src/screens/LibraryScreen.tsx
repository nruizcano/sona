import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Library } from '@shared/domain/library'
import { LibrarySongItem } from '../library/LibrarySongItem'
import { useLibrary } from '../library/useLibrary'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { buttonClasses } from '../ui/buttonStyles'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Plus } from '../ui/icons'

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

function SongList({ library }: { library: Library }): React.JSX.Element {
  const { t } = useTranslation('library')
  // El orden llega hecho de `main` (CA4: última edición, la más reciente primero).
  return (
    <ul aria-label={t('songsLabel')} className="flex flex-col gap-4">
      {library.songs.map((song) => (
        <LibrarySongItem key={song.id} song={song} />
      ))}
    </ul>
  )
}

/**
 * P1 Mi librería (SONA-25, H-010): canciones agrupadas con sus arreglos,
 * ordenadas por última edición. Los filtros y la búsqueda (H-011) llegan con
 * su ticket.
 *
 * El `<h1>` está desde el principio y es siempre el mismo elemento (un solo
 * `Page`, ADR 0015 D5). Al reintentar tras un error, el foco vuelve al `<h1>`
 * para no perderse cuando desaparece el botón.
 */
export function LibraryScreen(): React.JSX.Element {
  const { t } = useTranslation('library')
  const errorMessage = useErrorMessage()
  const { view, reload } = useLibrary()
  const titleRef = useRef<HTMLHeadingElement>(null)

  const hasSongs = view.status === 'ready' && view.library.songs.length > 0

  function retry(): void {
    titleRef.current?.focus()
    reload()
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
      content = hasSongs ? <SongList library={view.library} /> : <EmptyLibrary />
      break
  }

  return (
    <Page
      title={t('title')}
      titleRef={titleRef}
      actions={hasSongs ? <NewSongLink>{t('newSong')}</NewSongLink> : undefined}
    >
      {content}
    </Page>
  )
}
