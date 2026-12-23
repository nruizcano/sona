import { useEffect, useRef, type RefObject } from 'react'
import { NavigationType, Outlet, useLocation, useNavigationType } from 'react-router'
import { useNarrowLayout } from './narrowLayout'
import { Sidebar } from './Sidebar'

/**
 * Al cambiar de ruta, lleva el foco al `<h1>` de la pantalla nueva (o a
 * `<main>` si no hay) y el *scroll* de `<main>` arriba (ADR 0015 D5).
 * - En la primera carga no mueve el foco. Las redirecciones del arranque
 *   (`/` → `/library`, con `replace`) cuentan como primera carga.
 * - Después, cualquier cambio de ruta lo mueve, también los que solo cambian
 *   un parámetro (de una sección de Ajustes a otra).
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
    const heading = main.querySelector<HTMLElement>('h1')
    ;(heading ?? main).focus({ preventScroll: true })
    main.scrollTop = 0
  }, [pathname, navigationType, mainRef])
}

/**
 * Armazón de la app (P0, ADR 0015 D3): barra lateral y un único `<main>` con
 * la pantalla de la ruta. La barra se pliega a iconos cuando la ventana es
 * estrecha para el tamaño de texto elegido (ADR 0014 D6). `<main>` es el que
 * hace *scroll*, no la ventana.
 *
 * `<main>` y la barra llevan `relative`: los textos `sr-only` son `absolute` y,
 * sin un contenedor posicionado, estiran el documento y sale un segundo *scroll*.
 */
export function AppShell(): React.JSX.Element {
  const narrow = useNarrowLayout()
  const mainRef = useRef<HTMLElement>(null)
  useFocusOnRouteChange(mainRef)

  return (
    <div className="flex h-screen bg-bg text-text">
      <Sidebar collapsed={narrow} />
      <main ref={mainRef} tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
