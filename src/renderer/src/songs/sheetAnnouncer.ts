import { createContext, useContext } from 'react'

/**
 * Anuncia un texto en la región viva educada de la ficha (P3), la que ya
 * anuncia la llegada de datos (WCAG 4.1.3). La usan las acciones de la autora
 * que no mueven el foco a un texto que lo diga (verificar, guardar, quitar
 * la edición). La librería (P1) pone la suya para las acciones de sus arreglos
 * (SONA-27). Fuera de las dos no hace nada.
 */
export const SheetAnnouncerContext = createContext<(message: string) => void>(() => undefined)

export function useSheetAnnouncer(): (message: string) => void {
  return useContext(SheetAnnouncerContext)
}
