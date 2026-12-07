import { useTranslation } from 'react-i18next'
import { Page } from '../shell/Page'
import { CoverForm } from '../songs/CoverForm'
import { OriginalForm } from '../songs/OriginalForm'
import { Tabs } from '../ui/Tabs'

/**
 * P2 Nueva canción (SONA-24): "¿Qué vas a crear?" con Cover (a mano) y
 * Composición. En M1 se crea solo la canción, sin arreglo; al crearla se abre
 * su ficha (P3). Importar llega en M2 y la búsqueda de covers (H-020), con su
 * ticket.
 */
export function NewSongScreen(): React.JSX.Element {
  const { t } = useTranslation('newSong')
  return (
    <Page title={t('title')}>
      <Tabs
        label={t('kindLabel')}
        items={[
          { value: 'cover', label: t('kinds.cover'), content: <CoverForm /> },
          { value: 'original', label: t('kinds.original'), content: <OriginalForm /> }
        ]}
      />
    </Page>
  )
}
