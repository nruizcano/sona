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
 * autora, 2026-12-07). Los covers a mano no comprueban duplicados; los creados
 * desde MusicBrainz (H-020, SONA-28) no se duplican: `songs.mbid` es único.
 *
 * Título, artista, álbum, año y duración de una grabación de MusicBrainz se
 * guardan solo en las columnas de `songs`, no en `song_field_values`: la ADR
 * 0002 D1 reserva esa tabla a los datos de la ficha (`SONG_FIELDS`). La
 * procedencia de esa cabecera es el propio `mbid` (fuente MusicBrainz; la URL
 * pública sale de `musicBrainzRecordingUrl(mbid)`).
 *
 * La librería (H-010, SONA-25) ya devuelve los arreglos de cada canción, para
 * que la interfaz los muestre en M2 sin cambiar el contrato.
 */
import { asc, eq, inArray, sql } from 'drizzle-orm'
import type { Library, LibraryArrangement, LibrarySong } from '@shared/domain/library'
import {
  normalizeForSearch,
  type CreateCoverFromRecordingInput,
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
import { arrangements, songFieldValues, songs } from '../schema'

export interface SongsRepository {
  /** Cover introducido a mano (H-022): título y artista; el resto, vacío. */
  createCover(input: CreateCoverInput): SongSummary
  /** Composición propia (H-021): título, tonalidad, compás y tempo; sin artista. */
  createOriginal(input: CreateOriginalInput): SongSummary
  /**
   * Cover desde una grabación de MusicBrainz (H-020 CA2). Si ya hay una canción
   * con ese MBID, no crea otra y devuelve su id (CA3). La comprobación la hace
   * la propia inserción (`ON CONFLICT (mbid) DO NOTHING`), así que no hay
   * carrera entre comprobar e insertar.
   */
  createCoverFromRecording(input: CreateCoverFromRecordingInput): CreateFromRecordingResult
  /** Id de la canción de cada MBID que ya está en la librería (los que no están, no aparecen). */
  findSongIdsByMbids(mbids: readonly string[]): Map<string, string>
  /** Datos de la ficha mínima, o `undefined` si la canción no existe. */
  getSummary(id: string): SongSummary | undefined
  /** Librería (H-010): todas las canciones con sus arreglos, ya ordenadas (CA4). */
  listLibrary(): Library
  /**
   * Borra la canción y, en cascada (claves foráneas), su ficha, sus arreglos y
   * las tomas de estos. Las filas de `ai_usage` se quedan sin canción: el gasto
   * no se pierde. `false` si no existía.
   */
  deleteSong(id: string): boolean
}

/** Resultado de `createCoverFromRecording`. */
export type CreateFromRecordingResult =
  { status: 'created'; song: SongSummary } | { status: 'exists'; songId: string }

export interface SongsRepositoryOptions {
  /** Reloj (los tests fijan la fecha). */
  now?: () => Date
}

type SongRow = typeof songs.$inferSelect

const isMode = (value: string): value is Mode => (MODES as readonly string[]).includes(value)
const isBeatType = (value: number): value is BeatType =>
  (BEAT_TYPES as readonly number[]).includes(value)

/** Tonalidad desnormalizada (`key_tonic`, `key_mode`) → valor (`null` si falta o no es válida). */
export function toKey(tonic: string | null, mode: string | null): KeyValue | null {
  return tonic !== null && mode !== null && isMode(mode) ? { tonic, mode } : null
}

/** Columnas desnormalizadas → valores de la ficha mínima (`null` si faltan o no son válidos). */
function toSummary(row: SongRow): SongSummary {
  const key = toKey(row.keyTonic, row.keyMode)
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

/** Comparación de textos sin depender del idioma del sistema (orden estable entre equipos). */
const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Arreglos: última edición descendente; a igualdad, nombre normalizado y id ascendentes. */
export function compareArrangements(
  a: { updatedAt: string; nameNorm: string; id: string },
  b: { updatedAt: string; nameNorm: string; id: string }
): number {
  return (
    compareText(b.updatedAt, a.updatedAt) ||
    compareText(a.nameNorm, b.nameNorm) ||
    compareText(a.id, b.id)
  )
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

  /**
   * Canciones con su número de arreglos y su última edición: el máximo entre
   * `songs.updated_at` y el `updated_at` de sus arreglos. Las fechas son ISO
   * 8601 en UTC con el mismo formato, así que se comparan como texto.
   * `max(a, b)` con dos argumentos es el escalar de SQLite; con uno, el agregado.
   */
  const lastEditedAt = sql<string>`max(${songs.updatedAt}, coalesce(max(${arrangements.updatedAt}), ${songs.updatedAt}))`
  const selectLibrarySongs = db
    .select({
      id: songs.id,
      kind: songs.kind,
      title: songs.title,
      artist: songs.artist,
      keyTonic: songs.keyTonic,
      keyMode: songs.keyMode,
      lastEditedAt
    })
    .from(songs)
    .leftJoin(arrangements, eq(arrangements.songId, songs.id))
    .groupBy(songs.id)
    .orderBy(sql`${lastEditedAt} desc`, asc(songs.titleNorm), asc(songs.id))
    .prepare()

  /** Todos los arreglos (una sola consulta: sin N+1). Se ordenan después, en `compareArrangements`. */
  const selectLibraryArrangements = db
    .select({
      id: arrangements.id,
      songId: arrangements.songId,
      name: arrangements.name,
      origin: arrangements.origin,
      keyTonic: arrangements.keyTonic,
      keyMode: arrangements.keyMode,
      updatedAt: arrangements.updatedAt
    })
    .from(arrangements)
    .prepare()

  function listLibrary(): Library {
    // Las dos lecturas en una transacción: una foto coherente de la BD.
    return db.transaction(() => {
      const bySong = new Map<string, (LibraryArrangement & { nameNorm: string })[]>()
      for (const row of selectLibraryArrangements.all()) {
        const list = bySong.get(row.songId) ?? []
        list.push({
          id: row.id,
          name: row.name,
          origin: row.origin,
          key: toKey(row.keyTonic, row.keyMode),
          updatedAt: row.updatedAt,
          nameNorm: normalizeForSearch(row.name)
        })
        bySong.set(row.songId, list)
      }
      const librarySongs: LibrarySong[] = selectLibrarySongs.all().map((row) => {
        const list = (bySong.get(row.id) ?? [])
          .sort(compareArrangements)
          .map(({ nameNorm: _nameNorm, ...arrangement }) => arrangement)
        return {
          id: row.id,
          kind: row.kind,
          title: row.title,
          artist: row.artist,
          key: toKey(row.keyTonic, row.keyMode),
          arrangementCount: list.length,
          lastEditedAt: row.lastEditedAt,
          arrangements: list
        }
      })
      return { songs: librarySongs }
    })
  }

  const selectIdByMbid = db
    .select({ id: songs.id })
    .from(songs)
    .where(eq(songs.mbid, sql.placeholder('mbid')))
    .prepare()

  return {
    getSummary,
    listLibrary,

    deleteSong(id) {
      return db.delete(songs).where(eq(songs.id, id)).run().changes > 0
    },

    findSongIdsByMbids(mbids) {
      const found = new Map<string, string>()
      if (mbids.length === 0) return found
      // Una búsqueda devuelve como mucho 25 grabaciones: muy por debajo del
      // límite de parámetros de SQLite.
      const rows = db
        .select({ id: songs.id, mbid: songs.mbid })
        .from(songs)
        .where(inArray(songs.mbid, [...new Set(mbids)]))
        .all()
      for (const row of rows) {
        if (row.mbid !== null) found.set(row.mbid, row.id)
      }
      return found
    },

    createCoverFromRecording({ mbid, title, artist, album, year, durationMs }) {
      const id = crypto.randomUUID()
      const timestamp = now().toISOString()
      const { changes } = db
        .insert(songs)
        .values({
          id,
          kind: 'cover',
          title,
          artist,
          album,
          year,
          durationMs,
          mbid,
          titleNorm: normalizeForSearch(title),
          artistNorm: normalizeForSearch(artist),
          createdAt: timestamp,
          updatedAt: timestamp
        })
        // Solo se ignora el conflicto del MBID; cualquier otro error se lanza.
        .onConflictDoNothing({ target: songs.mbid })
        .run()
      if (changes === 0) {
        const existing = selectIdByMbid.get({ mbid })
        if (!existing) throw new Error('Conflicto de MBID sin canción existente')
        return { status: 'exists', songId: existing.id }
      }
      return { status: 'created', song: getCreated(id) }
    },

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
