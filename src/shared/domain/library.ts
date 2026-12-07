import * as z from 'zod'
import { ARRANGEMENT_ORIGINS } from './arrangement'
import { SONG_KINDS } from './song'
import { KeyValueSchema } from './songFacts'

/**
 * Librería (H-010, pantalla P1): canciones agrupadas con sus arreglos.
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * Orden (H-010 CA4), lo fija `main`:
 * - Canciones por `lastEditedAt` descendente; a igualdad, por título
 *   normalizado (`normalizeForSearch`) y luego por id, ascendentes.
 * - Arreglos de cada canción por `updatedAt` descendente; a igualdad, por
 *   nombre normalizado y luego por id, ascendentes.
 */

/** Arreglo dentro de una canción de la librería (H-010 CA2). */
export const LibraryArrangementSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  /** `created` = arreglo; `imported` = importada sin editar. */
  origin: z.enum(ARRANGEMENT_ORIGINS),
  /** Tonalidad del primer compás del arreglo; `null` si no se conoce. */
  key: KeyValueSchema.nullable(),
  /** Última edición del arreglo. */
  updatedAt: z.iso.datetime()
})
export type LibraryArrangement = z.infer<typeof LibraryArrangementSchema>

/** Canción de la librería (H-010 CA1) con sus arreglos (CA2). Sin arreglos = «Solo ficha» (CA3). */
export const LibrarySongSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(SONG_KINDS),
    title: z.string().min(1),
    /** `null` en composiciones propias («Composición propia»). */
    artist: z.string().min(1).nullable(),
    /** Tonalidad original (valor elegido de la ficha); `null` si no hay. */
    key: KeyValueSchema.nullable(),
    /** = `arrangements.length`. */
    arrangementCount: z.int().min(0),
    /** Máximo entre la última edición de la ficha y la de sus arreglos. */
    lastEditedAt: z.iso.datetime(),
    arrangements: z.array(LibraryArrangementSchema)
  })
  .refine((song) => song.arrangementCount === song.arrangements.length, {
    message: 'arrangementCount no coincide con los arreglos',
    path: ['arrangementCount']
  })
export type LibrarySong = z.infer<typeof LibrarySongSchema>

/** Salida de `songs:list`. Objeto (no array) para poder ampliarlo sin romper el contrato. */
export const LibrarySchema = z.object({
  songs: z.array(LibrarySongSchema)
})
export type Library = z.infer<typeof LibrarySchema>
