import { createContext, useContext, useEffect } from 'react'

/** Apunta una edición sin guardar; devuelve la función que la quita. */
export type RegisterUnsavedEdit = () => () => void

/** Fuera de la librería no hay a quién avisar: no hace nada. */
export const UnsavedEditsContext = createContext<RegisterUnsavedEdit>(() => () => undefined)

/**
 * Mientras `dirty` sea `true`, salir de la ficha pide confirmación
 * (`UnsavedEditsGuard`, SONA-54). Al guardar o cancelar, el formulario se
 * desmonta y deja de contar.
 */
export function useUnsavedEdit(dirty: boolean): void {
  const register = useContext(UnsavedEditsContext)
  useEffect(() => (dirty ? register() : undefined), [dirty, register])
}
