import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '../router/paths'
import { Page } from '../shell/Page'

/** Ruta desconocida (`*`, ADR 0015 D3): texto y enlace a Mi librería, sin redirigir en silencio. */
export function NotFoundScreen(): React.JSX.Element {
  const { t } = useTranslation('shell')
  return (
    <Page title={t('notFound.title')}>
      <p>{t('notFound.text')}</p>
      <p>
        <Link to={paths.library()} className="text-accent underline">
          {t('notFound.backToLibrary')}
        </Link>
      </p>
    </Page>
  )
}
