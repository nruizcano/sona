import { useTranslation } from 'react-i18next'
import { Page } from '../shell/Page'
import { CoverTab } from '../songs/CoverTab'
import { OriginalForm } from '../songs/OriginalForm'
import { Tabs } from '../ui/Tabs'

/**
 * P2 Nueva canción (SONA-24, SONA-28): "¿Qué vas a crear?" con Cover (buscado
 * en MusicBrainz, H-020, o a mano, H-022) y Composición (H-021). En M1 se crea
 * solo la canción, sin arreglo; al crearla se abre su ficha (P3). Importar
 * llega en M2.
 */
export function NewSongScreen(): React.JSX.Element {
  const { t } = useTranslation('newSong')
  return (
    <Page title={t('title')}>
      <Tabs
        label={t('kindLabel')}
        items={[
          { value: 'cover', label: t('kinds.cover'), content: <CoverTab /> },
          { value: 'original', label: t('kinds.original'), content: <OriginalForm /> }
        ]}
      />
    </Page>
  )
}
