import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { Page } from '../shell/Page'
import { CoverTab } from '../songs/CoverTab'
import { newSongRequestFrom } from '../songs/newSongLocationState'
import { OriginalForm } from '../songs/OriginalForm'
import { Tabs } from '../ui/Tabs'

/**
 * P2 Nueva canción (SONA-24, SONA-28): "¿Qué vas a crear?" con Cover (buscado
 * en MusicBrainz, H-020, o a mano, H-022) y Composición (H-021). En M1 se crea
 * solo la canción, sin arreglo; al crearla se abre su ficha (P3). Importar
 * llega en M2. Desde Inicio (SONA-55) llega con una búsqueda, que se lanza al
 * entrar, o con la pestaña Composición.
 */
export function NewSongScreen(): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const { state } = useLocation() as { state: unknown }
  const [request] = useState(() => newSongRequestFrom(state))
  const [search, setSearch] = useState(request?.kind === 'cover' ? request.search : null)
  return (
    <Page title={t('title')}>
      <Tabs
        label={t('kindLabel')}
        defaultValue={request?.kind ?? 'cover'}
        items={[
          {
            value: 'cover',
            label: t('kinds.cover'),
            content: <CoverTab initialSearch={search} onSearchStarted={() => setSearch(null)} />
          },
          { value: 'original', label: t('kinds.original'), content: <OriginalForm /> }
        ]}
      />
    </Page>
  )
}
