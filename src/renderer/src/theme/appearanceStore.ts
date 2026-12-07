import type { SonaApi, Unsubscribe } from '@shared/ipc/api'
import type { Appearance } from '@shared/ui/appearance'
import { applyAppearance } from './appearance'

/**
 * Estado global de "Apariencia y accesibilidad" en el renderer (ADR 0014 D6,
 * SONA-42). Guarda los ajustes **guardados** (los que devuelve `main`) y los
 * aplica a `<html>` con `applyAppearance`, que además sigue a Windows en los
 * valores `system` (contraste y movimiento).
 *
 * - `set` se llama con los ajustes completos que llegan de `main`: el arranque
 *   (`appearance:getSettings`), la respuesta de `appearance:setSettings` y el
 *   evento `appearance:settingsChanged`. Si no cambia nada, no hace nada.
 * - `setPreview` es para la página de muestra (ADR 0014 D7): aplica unos
 *   ajustes **sin guardarlos** mientras está abierta. Con `null` se vuelven a
 *   aplicar los guardados, también los que hayan cambiado entretanto. Así la
 *   página nunca pisa los ajustes guardados al salir.
 *
 * Funciones sin `this`, para `useSyncExternalStore`.
 */
export interface AppearanceStore {
  readonly subscribe: (listener: () => void) => () => void
  /** Ajustes guardados (no la vista previa). */
  readonly getSnapshot: () => Appearance
  readonly set: (next: Appearance) => void
  readonly setPreview: (preview: Appearance | null) => void
  /** Se da de baja de las *media queries* del sistema (tests y cierre). */
  readonly dispose: () => void
}

function sameAppearance(a: Appearance, b: Appearance): boolean {
  return (Object.keys(a) as (keyof Appearance)[]).every((key) => a[key] === b[key])
}

/**
 * Crea el almacén y aplica `initial` a `root` en el momento (antes del primer
 * render, `main.tsx`). `matchMedia` se puede sustituir en los tests (`null`:
 * sin preferencias del sistema).
 */
export function createAppearanceStore(
  root: HTMLElement,
  initial: Appearance,
  matchMedia?: ((query: string) => MediaQueryList) | null
): AppearanceStore {
  let saved: Appearance = { ...initial }
  let preview: Appearance | null = null
  const listeners = new Set<() => void>()

  const apply = (appearance: Appearance): (() => void) =>
    matchMedia === undefined
      ? applyAppearance(root, appearance)
      : applyAppearance(root, appearance, matchMedia)

  let disposeApplied = apply(saved)

  const reapply = (): void => {
    disposeApplied()
    disposeApplied = apply(preview ?? saved)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => saved,
    set(next) {
      if (sameAppearance(saved, next)) return
      saved = { ...next }
      if (!preview) reapply()
      for (const listener of listeners) listener()
    },
    setPreview(next) {
      if (next === null && preview === null) return
      if (next !== null && preview !== null && sameAppearance(preview, next)) return
      preview = next === null ? null : { ...next }
      reapply()
    },
    dispose() {
      disposeApplied()
      disposeApplied = () => {}
    }
  }
}

/**
 * Mantiene el almacén al día con `appearance:settingsChanged` (lo emite `main`
 * tras cada cambio guardado, también desde otra ventana). Devuelve la baja, o
 * `null` si el puente no ofrece el evento (se registra el error; la app sigue
 * con los ajustes que ya tiene).
 */
export function followAppearanceChanges(
  store: Pick<AppearanceStore, 'set'>,
  api: Pick<SonaApi, 'appearance'>
): Unsubscribe | null {
  try {
    return api.appearance.onSettingsChanged((next) => store.set(next))
  } catch (error) {
    console.error('[ipc] appearance:settingsChanged no disponible', error)
    return null
  }
}
