import { lazy, Suspense } from 'react'
import { App } from './App'
import { UI_CATALOG_HASH, useHash } from './dev/route'

/**
 * Página de muestra (ADR 0014 D7): **solo en desarrollo**. Con
 * `import.meta.env.DEV` en `false`, el bundler elimina la importación y la
 * página no entra en la app empaquetada.
 */
const UiCatalog = import.meta.env.DEV
  ? lazy(() => import('./dev/UiCatalog').then((module) => ({ default: module.UiCatalog })))
  : null

/** Elige la pantalla. La navegación real llegará con SONA-23. */
export function Root(): React.JSX.Element {
  const hash = useHash()
  if (UiCatalog && hash === UI_CATALOG_HASH) {
    return (
      <Suspense fallback={null}>
        <UiCatalog />
      </Suspense>
    )
  }
  return <App />
}
