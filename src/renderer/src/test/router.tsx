import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import type { MidiConnectionStore } from '../midi/connection'
import { MidiConnectionContext } from '../midi/useMidiConnection'
import { routes as appRoutes } from '../router/routes'
import { createTestMidiStore } from './midi'
import {
  renderWithProviders,
  type RenderWithProvidersOptions,
  type RenderWithProvidersResult
} from './render'

export interface RenderWithRouterOptions extends RenderWithProvidersOptions {
  /** Rutas propias (por defecto, las mismas `routes` de la app). */
  routes?: RouteObject[]
  /** Conexión MIDI (por defecto, la de jsdom: sin Web MIDI). */
  midi?: MidiConnectionStore
}

export interface RenderWithRouterResult extends RenderWithProvidersResult {
  router: ReturnType<typeof createMemoryRouter>
  user: UserEvent
  midi: MidiConnectionStore
}

/**
 * Render con el router en memoria (ADR 0015 D7): las mismas rutas que la app,
 * empezando en `initialPath`, dentro de los proveedores de los tests (i18n con
 * el catálogo real y la conexión MIDI). La ruta se comprueba con
 * `router.state.location.pathname` y la pantalla por su `<h1>`.
 */
export function renderWithRouter(
  initialPath: string,
  { routes = appRoutes, midi = createTestMidiStore(), ...options }: RenderWithRouterOptions = {}
): RenderWithRouterResult {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] })
  const user = userEvent.setup()
  const result = renderWithProviders(
    <MidiConnectionContext value={midi}>
      <RouterProvider router={router} />
    </MidiConnectionContext>,
    options
  )
  return { ...result, router, user, midi }
}
