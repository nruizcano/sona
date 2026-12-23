import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { HomeSearch } from '../home/HomeSearch'
import { RecentSongs } from '../home/RecentSongs'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'
import type { NewSongLocationState } from '../songs/newSongLocationState'
import { useSongs } from '../stores/songsStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

const ORIGINAL_TAB: NewSongLocationState = { kind: 'original' }

/**
 * Inicio (SONA-55): lo que se ve al abrir Sona. Un buscador para empezar un
 * cover, un enlace para una composición propia y las últimas canciones con lo
 * que les falta. Sin canciones, solo el buscador; mientras cargan no se dice
 * nada, porque lo principal ya está a la vista.
 */
export function HomeScreen(): React.JSX.Element {
  const { t } = useTranslation(['home', 'library'])
  const errorMessage = useErrorMessage()
  const view = useSongs((state) => state.library)
  const load = useSongs((state) => state.load)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // `main` es la fuente de verdad: al entrar se pide la librería otra vez.
  useEffect(() => {
    void load()
  }, [load])

  function retry(): void {
    // El botón desaparece al reintentar: el foco no se pierde.
    titleRef.current?.focus()
    void load()
  }

  return (
    // Centrado en vertical; si no cabe (ventana baja, texto grande), empieza arriba.
    <div className="flex min-h-full flex-col bg-gradient-halo">
      <Page
        title={t('title')}
        documentTitle={t('documentTitle')}
        titleRef={titleRef}
        centered
        className="my-auto"
      >
        <HomeSearch />
        <p className="text-center">
          <Link to={paths.newSong()} state={ORIGINAL_TAB} className="text-accent underline">
            {t('original')}
          </Link>
        </p>
        {view.status === 'error' && (
          <Alert
            tone="danger"
            title={t('library:error.title')}
            action={<Button onClick={retry}>{t('library:error.retry')}</Button>}
          >
            {errorMessage(view.error).text}
          </Alert>
        )}
        {view.status === 'ready' && view.library.songs.length > 0 && (
          <RecentSongs songs={view.library.songs} />
        )}
      </Page>
    </div>
  )
}
