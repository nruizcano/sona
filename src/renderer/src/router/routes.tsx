import { Navigate, type RouteObject } from 'react-router'
import { HomeScreen } from '../screens/HomeScreen'
import { LibraryLayout } from '../screens/LibraryLayout'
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
      },
      {
        path: ROUTE_PATTERNS.scoreSample,
        lazy: async () => ({
          Component: (await import('../dev/score/ScoreSample')).ScoreSample
        })
      }
    ]
  : []

/**
 * Mapa de rutas del MVP (ADR 0015 D3). Sin efectos: lo importan los tests
 * (`renderWithRouter`) y `router.ts`. Una sola ruta raíz con el armazón; las
 * pantallas son hijas. Un `ErrorBoundary` sin ruta recoge los fallos de las
 * pantallas sin quitar la barra lateral; el de la raíz, los del armazón.
 * `/` es Inicio (SONA-55), lo que se ve al arrancar.
 * P3 (`/library/songs/:songId`) es hija de la librería y se ve a su lado. P4
 * (`/library/arrangements/:arrangementId`) ocupa la pantalla entera y se carga
 * al abrirla: VexFlow pesa.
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
          { index: true, Component: HomeScreen },
          {
            // La ficha se ve junto a la lista (SONA-54): es su ruta hija.
            path: ROUTE_PATTERNS.library,
            Component: LibraryLayout,
            children: [
              { ErrorBoundary: PageError, path: ROUTE_PATTERNS.song, Component: SongScreen }
            ]
          },
          {
            path: ROUTE_PATTERNS.arrangement,
            lazy: async () => ({
              Component: (await import('../workspace/WorkspaceScreen')).WorkspaceScreen
            })
          },
          { path: ROUTE_PATTERNS.newSong, Component: NewSongScreen },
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
