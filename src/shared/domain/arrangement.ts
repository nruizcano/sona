/**
 * Arreglos (ADR 0002 D1). Por ahora solo lo que necesita la librería (H-010).
 *
 * Sin zod: lo puede importar cualquiera.
 */

/**
 * Origen de un arreglo: creado en Sona o importado sin editar (pasa a `created`
 * en la primera edición, H-012). Igual que `ARRANGEMENT_ORIGINS` de
 * `src/main/db/schema.ts` (lo comprueba un test).
 */
export const ARRANGEMENT_ORIGINS = ['created', 'imported'] as const
export type ArrangementOrigin = (typeof ARRANGEMENT_ORIGINS)[number]
