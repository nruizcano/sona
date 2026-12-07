import { useTranslation } from 'react-i18next'
import { Page } from '../shell/Page'

/** P1 Mi librería: esqueleto del armazón (SONA-23). El contenido llega con SONA-25. */
export function LibraryScreen(): React.JSX.Element {
  const { t } = useTranslation('library')
  return (
    <Page title={t('title')}>
      <p className="text-muted">{t('placeholder')}</p>
    </Page>
  )
}
