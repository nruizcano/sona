import { useTranslation } from 'react-i18next'
import { Page } from '../shell/Page'

/** P2 Nueva partitura: esqueleto del armazón (SONA-23). El contenido llega con SONA-24. */
export function NewSongScreen(): React.JSX.Element {
  const { t } = useTranslation('newSong')
  return (
    <Page title={t('title')}>
      <p className="text-muted">{t('placeholder')}</p>
    </Page>
  )
}
