import { clsx } from 'clsx'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useOutlet, useParams } from 'react-router'
import { UnsavedEditsGuard } from '../songs/UnsavedEditsGuard'
import { useNarrowLayout } from '../shell/narrowLayout'
import { LibraryScreen } from './LibraryScreen'

/**
 * Ancho de ventana, en `rem`, desde el que caben la lista y la ficha a la vez.
 * Por debajo (ventana estrecha o texto grande), la ficha ocupa todo el ancho.
 */
export const SPLIT_LAYOUT_MIN_REM = 64

interface SheetPane {
  songId: string | undefined
  outlet: ReactNode
}

const NO_SHEET: SheetPane = { songId: undefined, outlet: null }

/**
 * Mi librería con la ficha al lado (SONA-54; ADR 0015, precisión del
 * 2026-12-23). La ficha es una ruta hija: la lista no se desmonta al abrirla,
 * cambiarla o cerrarla, y conserva sus filtros y su posición.
 *
 * - El movimiento es una sola transición: la lista pasa de ocupar todo el
 *   ancho a la mitad y la ficha, que va detrás con su ancho final, entra
 *   empujada desde la derecha. `overflow-x-clip` recorta lo que queda fuera (con
 *   `hidden`, enfocar algo de la ficha desplazaría el contenedor).
 * - Al cerrar, la ficha sigue pintada (e `inert`) hasta que acaba el
 *   movimiento. Con movimiento reducido no hay transición y se quita al momento.
 */
export function LibraryLayout(): React.JSX.Element {
  const { t } = useTranslation('library')
  const { songId } = useParams()
  const outlet = useOutlet()
  const stacked = useNarrowLayout(SPLIT_LAYOUT_MIN_REM)
  const listRef = useRef<HTMLElement>(null)

  // La última ficha abierta: la que se pinta mientras se cierra.
  const [pane, setPane] = useState<SheetPane>(() => ({ songId, outlet }))
  // Canción a la que vuelve el foco al cerrar la ficha.
  const [lastSongId, setLastSongId] = useState(songId)
  if (songId !== undefined && pane.songId !== songId) {
    setPane({ songId, outlet })
    setLastSongId(songId)
  }
  const isOpen = songId !== undefined
  const closing = !isOpen && pane.songId !== undefined

  useLayoutEffect(() => {
    if (!closing) return
    let current = true
    const animations = listRef.current?.getAnimations?.() ?? []
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (current) setPane(NO_SHEET)
    })
    return () => {
      current = false
    }
  }, [closing])

  const split = isOpen && !stacked
  return (
    <div className="flex h-full overflow-x-clip">
      <section
        ref={listRef}
        aria-label={t('regions.list')}
        hidden={isOpen && stacked}
        className={clsx(
          'relative h-full shrink-0 overflow-y-auto transition-[width] duration-slow ease-standard',
          split ? 'w-1/2 border-e-thin border-border' : 'w-full'
        )}
      >
        <LibraryScreen openSongId={songId} returnFocusTo={isOpen ? undefined : lastSongId} />
      </section>
      <UnsavedEditsGuard>
        {(isOpen || closing) && (
          <section
            // Cada canción estrena panel: empieza arriba y sin ediciones de la anterior.
            key={songId ?? pane.songId}
            aria-label={t('regions.sheet')}
            inert={closing}
            className={clsx(
              'relative h-full shrink-0 overflow-y-auto',
              stacked ? 'w-full' : 'w-1/2'
            )}
          >
            {isOpen ? outlet : pane.outlet}
          </section>
        )}
      </UnsavedEditsGuard>
    </div>
  )
}
