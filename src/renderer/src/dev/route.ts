import { useSyncExternalStore } from 'react'

/**
 * Ruta de la página de muestra (ADR 0014 D7). Hasta que exista la navegación
 * de SONA-23, se abre con el enlace de desarrollo de `App` (`#ui-catalog`).
 */
export const UI_CATALOG_HASH = '#ui-catalog'

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** `location.hash` actual, que se actualiza al cambiar. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash)
}
