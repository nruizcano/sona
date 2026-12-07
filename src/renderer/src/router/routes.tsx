import { Navigate, type RouteObject } from 'react-router'
import { LibraryScreen } from '../screens/LibraryScreen'
import { NewSongScreen } from '../screens/NewSongScreen'
import { NotFoundScreen } from '../screens/NotFoundScreen'
import { SongScreen } from '../screens/SongScreen'
import { SettingsScreen } from '../settings/SettingsScreen'
import { AppShell } from '../shell/AppShell'
import { PageError, RouteError } from '../shell/RouteError'
import { DEFAULT_SETTINGS_SECTION, paths, ROUTE_PATTERNS } from './paths'

/**
 * Página de muestra (ADR 0014 D7): **solo en desarrollo**. Con
 * `import.meta.env.DEV` en `false`, Vite elimina la rama y la página no entra
 * en la app empaquetada.
 */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: ROUTE_PATTERNS.uiCatalog,
        lazy: async () => ({ Component: (await import('../dev/UiCatalog')).UiCatalog })
      }
    ]
  : []

/**
 * Mapa de rutas del MVP (ADR 0015 D3). Sin efectos: lo importan los tests
 * (`renderWithRouter`) y `router.ts`. Una sola ruta raíz con el armazón; las
 * pantallas son hijas. Un `ErrorBoundary` sin ruta recoge los fallos de las
 * pantallas sin quitar la barra lateral; el de la raíz, los del armazón.
 * P3 (`/library/songs/:songId`) es por ahora la ficha mínima (SONA-24). P4
 * (`/library/arrangements/:arrangementId`, M2, `lazy`) se añade con su ticket.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    Component: AppShell,
    ErrorBoundary: RouteError,
    children: [
      {
        ErrorBoundary: PageError,
        children: [
          { index: true, element: <Navigate to={paths.library()} replace /> },
          { path: ROUTE_PATTERNS.library, Component: LibraryScreen },
          { path: ROUTE_PATTERNS.newSong, Component: NewSongScreen },
          { path: ROUTE_PATTERNS.song, Component: SongScreen },
          {
            path: ROUTE_PATTERNS.settingsRoot,
            element: <Navigate to={paths.settings(DEFAULT_SETTINGS_SECTION)} replace />
          },
          { path: ROUTE_PATTERNS.settings, Component: SettingsScreen },
          ...devRoutes,
          { path: '*', Component: NotFoundScreen }
        ]
      }
    ]
  }
]
