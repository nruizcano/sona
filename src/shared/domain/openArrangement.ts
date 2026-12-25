import * as z from 'zod'
import { ScoreDocumentSchema } from './scoreSchema'

/**
 * Un arreglo con su partitura, tal como lo abre el espacio de trabajo (SONA-60, P4).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */
export const OpenArrangementSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  song: z.strictObject({ id: z.uuid(), title: z.string().min(1) }),
  /** Sube con cada guardado: quien guarde dirá de cuál partía (ADR 0002 D5). */
  revision: z.int().min(0),
  document: ScoreDocumentSchema
})
export type OpenArrangement = z.infer<typeof OpenArrangementSchema>

/** Guarda la partitura entera (SONA-61). Solo si nadie la ha guardado desde `baseRevision`. */
export const SaveDocumentInputSchema = z.strictObject({
  id: z.uuid(),
  document: ScoreDocumentSchema,
  baseRevision: z.int().min(0)
})
export type SaveDocumentInput = z.infer<typeof SaveDocumentInputSchema>

/** La revisión que queda tras guardar. */
export const SavedDocumentSchema = z.strictObject({ revision: z.int().min(1) })
