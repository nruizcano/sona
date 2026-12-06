import { useSyncExternalStore } from 'react'

/**
 * Movimiento reducido para lo que se anima con JS (desplazamientos, Canvas):
 * ADR 0014 D6. El valor efectivo ya está resuelto en `data-motion` de `<html>`
 * (lo pone `applyAppearance`, que tiene en cuenta "Efectos de animación" de
 * Windows y el ajuste de la app). Por eso aquí no se mira la *media query*.
 */
export function isReducedMotion(root: HTMLElement = document.documentElement): boolean {
  return root.getAttribute('data-motion') === 'reduce'
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
  return () => observer.disconnect()
}

/** `true` si hay que reducir el movimiento. Se actualiza al cambiar el ajuste. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => isReducedMotion())
}
