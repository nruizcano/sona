/**
 * Repositorio de arreglos (ADR 0002 D1; SONA-27, H-025).
 *
 * La tonalidad, el compás y el tempo de un arreglo viven en el primer compás de
 * su documento; las columnas son una copia para listar.
 */
import { eq } from 'drizzle-orm'
import {
  NEW_ARRANGEMENT_MEASURES,
  type CreateArrangementInput,
  type NamedArrangementInput
} from '@shared/domain/arrangementInput'
import { createEmptyScore } from '@shared/domain/createScore'
import type { LibraryArrangement } from '@shared/domain/library'
import type { SaveDocumentInput } from '@shared/domain/openArrangement'
import type { SonaDatabase } from '../client'
import { arrangements, midiTakes, songs } from '../schema'
import { toKey } from './songs'

/** Un arreglo con su documento tal como está guardado, sin comprobar. */
export interface StoredArrangement {
  id: string
  name: string
  song: { id: string; title: string }
  revision: number
  document: unknown
}

export interface ArrangementsRepository {
  /** `undefined` si el arreglo no existe. */
  get(id: string): StoredArrangement | undefined
  /**
   * Guarda la partitura y al día lo que copia la librería. Devuelve la revisión
   * que queda guardada; `undefined` si el arreglo no existe. Si no partía de la
   * última (`saved: false`), no escribe nada.
   */
  saveDocument(input: SaveDocumentInput): { saved: boolean; revision: number } | undefined
  /** Arreglo con una partitura vacía, o `undefined` si la canción no existe. */
  create(input: CreateArrangementInput): LibraryArrangement | undefined
  /** `undefined` si el arreglo no existe. */
  rename(input: NamedArrangementInput): LibraryArrangement | undefined
  /** Copia la partitura, los borradores y las tomas. `undefined` si el arreglo no existe. */
  duplicate(input: NamedArrangementInput): LibraryArrangement | undefined
  /** Borra el arreglo y sus tomas; la canción y su ficha se quedan. `false` si no existía. */
  delete(id: string): boolean
}

type ArrangementRow = typeof arrangements.$inferSelect

const toLibraryArrangement = (row: ArrangementRow): LibraryArrangement => ({
  id: row.id,
  name: row.name,
  origin: row.origin,
  key: toKey(row.keyTonic, row.keyMode),
  updatedAt: row.updatedAt
})

export function createArrangementsRepository(
  db: SonaDatabase,
  { now = () => new Date() }: { now?: () => Date } = {}
): ArrangementsRepository {
  return {
    get(id) {
      return db
        .select({
          id: arrangements.id,
          name: arrangements.name,
          song: { id: songs.id, title: songs.title },
          revision: arrangements.revision,
          document: arrangements.document
        })
        .from(arrangements)
        .innerJoin(songs, eq(songs.id, arrangements.songId))
        .where(eq(arrangements.id, id))
        .get()
    },

    saveDocument({ id, document, baseRevision }) {
      return db.transaction((tx) => {
        const stored = tx
          .select({ revision: arrangements.revision })
          .from(arrangements)
          .where(eq(arrangements.id, id))
          .get()
        if (!stored) return undefined
        if (stored.revision !== baseRevision) return { saved: false, revision: stored.revision }
        const revision = baseRevision + 1
        const first = document.measures[0]
        tx.update(arrangements)
          .set({
            document,
            schemaVersion: document.schemaVersion,
            revision,
            // Un arreglo importado deja de serlo en cuanto se edita (H-012).
            origin: 'created',
            keyTonic: first?.key?.tonic ?? null,
            keyMode: first?.key?.mode ?? null,
            tempoBpm: first?.tempo?.bpm ?? null,
            timeBeats: first?.time?.beats ?? null,
            timeBeatType: first?.time?.beatType ?? null,
            pendingDrafts: document.drafts.length,
            updatedAt: now().toISOString()
          })
          .where(eq(arrangements.id, id))
          .run()
        return { saved: true, revision }
      })
    },

    create({ songId, name, key, timeSignature, tempo }) {
      return db.transaction((tx) => {
        if (!tx.select({ id: songs.id }).from(songs).where(eq(songs.id, songId)).get()) {
          return undefined
        }
        const document = createEmptyScore({
          key,
          time: timeSignature,
          bpm: tempo.bpm,
          measureCount: NEW_ARRANGEMENT_MEASURES,
          newId: () => crypto.randomUUID()
        })
        const timestamp = now().toISOString()
        const row = tx
          .insert(arrangements)
          .values({
            songId,
            name,
            origin: 'created',
            document,
            schemaVersion: document.schemaVersion,
            keyTonic: key.tonic,
            keyMode: key.mode,
            tempoBpm: tempo.bpm,
            timeBeats: timeSignature.beats,
            timeBeatType: timeSignature.beatType,
            createdAt: timestamp,
            updatedAt: timestamp
          })
          .returning()
          .get()
        return toLibraryArrangement(row)
      })
    },

    rename({ id, name }) {
      const row = db
        .update(arrangements)
        .set({ name, updatedAt: now().toISOString() })
        .where(eq(arrangements.id, id))
        .returning()
        .get() as ArrangementRow | undefined
      return row && toLibraryArrangement(row)
    },

    duplicate({ id, name }) {
      return db.transaction((tx) => {
        const source = tx.select().from(arrangements).where(eq(arrangements.id, id)).get()
        if (!source) return undefined
        const takes = tx.select().from(midiTakes).where(eq(midiTakes.arrangementId, id)).all()
        const newTakeIds = new Map(takes.map((take) => [take.id, crypto.randomUUID() as string]))

        // Las notas y los borradores de la copia apuntan a sus propias tomas.
        const document: unknown =
          takes.length === 0
            ? source.document
            : JSON.parse(JSON.stringify(source.document), (property, value: unknown) =>
                property === 'takeId' && typeof value === 'string'
                  ? (newTakeIds.get(value) ?? value)
                  : value
              )

        const newId = crypto.randomUUID()
        const timestamp = now().toISOString()
        const copy = tx
          .insert(arrangements)
          .values({
            ...source,
            id: newId,
            name,
            document,
            revision: 0,
            createdAt: timestamp,
            updatedAt: timestamp
          })
          .returning()
          .get()
        // De una en una: cada toma puede ser grande.
        for (const take of takes) {
          tx.insert(midiTakes)
            .values({ ...take, id: newTakeIds.get(take.id)!, arrangementId: newId })
            .run()
        }
        return toLibraryArrangement(copy)
      })
    },

    delete(id) {
      return db.delete(arrangements).where(eq(arrangements.id, id)).run().changes > 0
    }
  }
}
