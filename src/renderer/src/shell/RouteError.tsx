import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { paths } from '../router/paths'
import { Page } from './Page'

/**
 * Contenido de un fallo de ruta (ADR 0015 D6): mensaje traducido y enlace a
 * Mi librería. La pila no se enseña: va a `console.error`.
 */
function ErrorContent(): React.JSX.Element {
  const { t } = useTranslation('shell')
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404

  useEffect(() => {
    if (!notFound) console.error('[router] fallo al pintar la pantalla', error)
  }, [error, notFound])

  const key = notFound ? 'notFound' : 'error'
  return (
    <Page title={t(`${key}.title`)}>
      <p>{t(`${key}.text`)}</p>
      <p>
        <Link to={paths.library()} className="text-accent underline">
          {t(`${key}.backToLibrary`)}
        </Link>
      </p>
    </Page>
  )
}

/** Fallo de una pantalla: se pinta dentro del `<main>` del armazón, con la barra lateral. */
export function PageError(): React.JSX.Element {
  return <ErrorContent />
}

/** Fallo del propio armazón (ruta raíz): sin barra lateral, con su propio `<main>`. */
export function RouteError(): React.JSX.Element {
  return (
    <main className="relative h-screen overflow-y-auto bg-bg text-text">
      <ErrorContent />
    </main>
  )
}
