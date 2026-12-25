import * as z from 'zod'
import { SongTextInputSchema } from './song'
import { KeySignatureInputSchema, TempoInputSchema, TimeSignatureInputSchema } from './songFacts'

/**
 * Entradas de los canales de arreglos (SONA-27, H-025). El nombre lo pone la
 * interfaz también al duplicar: el de por defecto depende del idioma y, una vez
 * creado, es un dato de la usuaria (ADR 0012).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */

/** Compases en silencio con los que nace un arreglo. */
export const NEW_ARRANGEMENT_MEASURES = 16

/** Arreglo nuevo de una canción. La interfaz propone los datos de la ficha (CA3). */
export const CreateArrangementInputSchema = z.strictObject({
  songId: z.uuid(),
  name: SongTextInputSchema,
  key: KeySignatureInputSchema,
  timeSignature: TimeSignatureInputSchema,
  tempo: TempoInputSchema
})
export type CreateArrangementInput = z.infer<typeof CreateArrangementInputSchema>

/** Arreglo y nombre: el nuevo al renombrar o el de la copia al duplicar. */
export const NamedArrangementInputSchema = z.strictObject({
  id: z.uuid(),
  name: SongTextInputSchema
})
export type NamedArrangementInput = z.infer<typeof NamedArrangementInputSchema>

export const ArrangementIdInputSchema = z.strictObject({ id: z.uuid() })
