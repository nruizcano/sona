import { useSyncExternalStore } from 'react'

/**
 * Ancho de la ventana, en `rem` de la raíz, por debajo del cual la barra
 * lateral se pliega a iconos (ADR 0014 D6, WCAG 1.4.10). Como el tamaño del
 * texto cambia el `rem`, la barra se pliega al subir el texto aunque la
 * ventana no cambie: con la ventana mínima (960 px) se pliega desde el 150 %
 * (40 rem) y sigue desplegada al 125 % (48 rem).
 */
export const NARROW_LAYOUT_MAX_REM = 48

const DEFAULT_ROOT_FONT_SIZE_PX = 16

/** `true` si un ancho en píxeles CSS cabe en menos de `maxRem`. */
export function isNarrowLayout(
  widthPx: number,
  rootFontSizePx: number,
  maxRem = NARROW_LAYOUT_MAX_REM
): boolean {
  const remPx =
    Number.isFinite(rootFontSizePx) && rootFontSizePx > 0
      ? rootFontSizePx
      : DEFAULT_ROOT_FONT_SIZE_PX
  return widthPx / remPx < maxRem
}

function readNarrow(maxRem: number): boolean {
  const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  return isNarrowLayout(window.innerWidth, fontSize, maxRem)
}

/** Se entera de los cambios de tamaño de ventana y de los `data-*` de apariencia de `<html>`. */
function subscribe(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true })
  return () => {
    window.removeEventListener('resize', onChange)
    observer.disconnect()
  }
}

/** `true` cuando la ventana es estrecha (menos de `maxRem`) para el tamaño de texto actual. */
export function useNarrowLayout(maxRem = NARROW_LAYOUT_MAX_REM): boolean {
  return useSyncExternalStore(subscribe, () => readNarrow(maxRem))
}
