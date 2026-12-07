/**
 * Repositorio de canciones (ADR 0002 D1).
 *
 * Al crear una composición, la tonalidad, el compás y el tempo se guardan como
 * valores de la ficha en `song_field_values` con procedencia «introducido por la
 * autora» (`provenance_kind = 'user'`, sin fuente) y marcados como elegidos; sus
 * valores se copian a las columnas de `songs` para listar y filtrar. Todo en una
 * transacción.
 *
 * En M1 se crea solo la canción con su ficha: ningún arreglo (decisión de la
 * autora, 2026-12-07). Los duplicados (H-020 CA3) no se comprueban aquí.
 */
import { eq, sql } from 'drizzle-orm'
import {
  normalizeForSearch,
  type CreateCoverInput,
  type CreateOriginalInput,
  type SongSummary
} from '@shared/domain/song'
import {
  BEAT_TYPES,
  type BeatType,
  type KeyValue,
  type TempoValue,
  type TimeSignatureValue
} from '@shared/domain/songFacts'
import { MODES, type Mode } from '@shared/music/format/types'
import type { SonaDatabase } from '../client'
import { songFieldValues, songs } from '../schema'

export interface SongsRepository {
  /** Cover introducido a mano (H-022): título y artista; el resto, vacío. */
  createCover(input: CreateCoverInput): SongSummary
  /** Composición propia (H-021): título, tonalidad, compás y tempo; sin artista. */
  createOriginal(input: CreateOriginalInput): SongSummary
  /** Datos de la ficha mínima, o `undefined` si la canción no existe. */
  getSummary(id: string): SongSummary | undefined
}

export interface SongsRepositoryOptions {
  /** Reloj (los tests fijan la fecha). */
  now?: () => Date
}

type SongRow = typeof songs.$inferSelect

const isMode = (value: string): value is Mode => (MODES as readonly string[]).includes(value)
const isBeatType = (value: number): value is BeatType =>
  (BEAT_TYPES as readonly number[]).includes(value)

/** Columnas desnormalizadas → valores de la ficha mínima (`null` si faltan o no son válidos). */
function toSummary(row: SongRow): SongSummary {
  const key: KeyValue | null =
    row.keyTonic !== null && row.keyMode !== null && isMode(row.keyMode)
      ? { tonic: row.keyTonic, mode: row.keyMode }
      : null
  const timeSignature: TimeSignatureValue | null =
    row.timeBeats !== null && row.timeBeatType !== null && isBeatType(row.timeBeatType)
      ? { beats: row.timeBeats, beatType: row.timeBeatType }
      : null
  const tempo: TempoValue | null = row.tempoBpm !== null ? { bpm: row.tempoBpm } : null
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    artist: row.artist,
    key,
    timeSignature,
    tempo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  }
}

export function createSongsRepository(
  db: SonaDatabase,
  { now = () => new Date() }: SongsRepositoryOptions = {}
): SongsRepository {
  const selectById = db
    .select()
    .from(songs)
    .where(eq(songs.id, sql.placeholder('id')))
    .prepare()

  function getSummary(id: string): SongSummary | undefined {
    const row = selectById.get({ id })
    return row ? toSummary(row) : undefined
  }

  /** Lee la canción recién creada. Si no está, es un bug: se lanza (INTERNAL). */
  function getCreated(id: string): SongSummary {
    const summary = getSummary(id)
    if (!summary) throw new Error('La canción recién creada no se encuentra')
    return summary
  }

  return {
    getSummary,

    createCover({ title, artist }) {
      const id = crypto.randomUUID()
      const timestamp = now().toISOString()
      db.insert(songs)
        .values({
          id,
          kind: 'cover',
          title,
          artist,
          titleNorm: normalizeForSearch(title),
          artistNorm: normalizeForSearch(artist),
          createdAt: timestamp,
          updatedAt: timestamp
        })
        .run()
      return getCreated(id)
    },

    createOriginal({ title, key, timeSignature, tempo }) {
      const id = crypto.randomUUID()
      const timestamp = now().toISOString()
      // Valores introducidos por la autora: elegidos, sin fuente ni idioma.
      const userValue = {
        songId: id,
        provenanceKind: 'user',
        isSelected: true,
        fetchedAt: timestamp
      } as const
      db.transaction((tx) => {
        tx.insert(songs)
          .values({
            id,
            kind: 'original',
            title,
            artist: null,
            titleNorm: normalizeForSearch(title),
            artistNorm: null,
            keyTonic: key.tonic,
            keyMode: key.mode,
            tempoBpm: tempo.bpm,
            timeBeats: timeSignature.beats,
            timeBeatType: timeSignature.beatType,
            createdAt: timestamp,
            updatedAt: timestamp
          })
          .run()
        tx.insert(songFieldValues)
          .values([
            { ...userValue, field: 'key', value: { tonic: key.tonic, mode: key.mode } },
            {
              ...userValue,
              field: 'timeSignature',
              value: { beats: timeSignature.beats, beatType: timeSignature.beatType }
            },
            { ...userValue, field: 'tempo', value: { bpm: tempo.bpm } }
          ])
          .run()
      })
      return getCreated(id)
    }
  }
}
