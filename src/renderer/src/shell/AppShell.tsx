import { useEffect, useRef, useState, type RefObject } from 'react'
import { NavigationType, Outlet, useLocation, useMatch, useNavigationType } from 'react-router'
import { ROUTE_PATTERNS } from '../router/paths'
import { useNarrowLayout } from './narrowLayout'
import { Sidebar } from './Sidebar'

/**
 * Al cambiar de ruta, lleva el foco al `<h1>` de la pantalla nueva (o a
 * `<main>` si no hay) y el *scroll* de `<main>` arriba (ADR 0015 D5).
 * - En la primera carga no mueve el foco. Las redirecciones del arranque
 *   (`/settings` → `/settings/piano`, con `replace`) cuentan como primera carga.
 * - Después, cualquier cambio de ruta lo mueve, también los que solo cambian
 *   un parámetro (de una sección de Ajustes a otra).
 * - Si la pantalla marca otro destino con `data-route-focus`, va a él: al cerrar
 *   una ficha, a su canción en la lista (SONA-54). El `<h1>` de una pantalla
 *   secundaria (`Page`, con `aria-level`) no cuenta.
 */
function useFocusOnRouteChange(mainRef: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const previousPathname = useRef(pathname)
  const userHasNavigated = useRef(false)

  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    if (navigationType === NavigationType.Replace && !userHasNavigated.current) return
    userHasNavigated.current = true

    const main = mainRef.current
    if (!main) return
    main.scrollTop = 0
    const marked = main.querySelector<HTMLElement>('[data-route-focus]')
    if (marked) {
      // La lista conserva su posición; solo se mueve si la canción no se ve.
      marked.focus({ preventScroll: true })
      marked.scrollIntoView?.({ block: 'nearest' })
      return
    }
    const heading = main.querySelector<HTMLElement>('h1:not([aria-level])')
    ;(heading ?? main).focus({ preventScroll: true })
  }, [pathname, navigationType, mainRef])
}

/**
 * Armazón de la app (P0, ADR 0015 D3): barra lateral y un único `<main>` con
 * la pantalla de la ruta. La barra se pliega a iconos cuando la ventana es
 * estrecha para el tamaño de texto elegido (ADR 0014 D6). `<main>` es el que
 * hace *scroll*, no la ventana. En el espacio de trabajo (P4) se puede plegar a mano.
 *
 * `<main>` y la barra llevan `relative`: los textos `sr-only` son `absolute` y,
 * sin un contenedor posicionado, estiran el documento y sale un segundo *scroll*.
 */
export function AppShell(): React.JSX.Element {
  const narrow = useNarrowLayout()
  const inWorkspace = useMatch(ROUTE_PATTERNS.arrangement) !== null
  const [folded, setFolded] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  useFocusOnRouteChange(mainRef)

  return (
    <div className="flex h-screen bg-bg text-text">
      <Sidebar
        collapsed={narrow || (inWorkspace && folded)}
        onToggle={inWorkspace && !narrow ? () => setFolded((value) => !value) : undefined}
      />
      <main ref={mainRef} tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
