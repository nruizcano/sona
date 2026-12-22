import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  normalizeForSearch,
  type CreateCoverFromRecordingInput,
  type CreateOriginalInput
} from '@shared/domain/song'
import type { DatabaseConnection } from '../client'
import { arrangements, songFieldValues, songs } from '../schema'
import { openTestDatabase } from '../testDatabase'
import { createSongsRepository, type SongsRepository } from './songs'

const NOW = new Date('2026-12-07T10:00:00.000Z')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const ORIGINAL: CreateOriginalInput = {
  title: 'Nana para Lúa',
  key: { tonic: 'Eb', mode: 'major' },
  timeSignature: { beats: 6, beatType: 8 },
  tempo: { bpm: 72.5 }
}

const RECORDING: CreateCoverFromRecordingInput = {
  mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69',
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: 'A Night at the Opera',
  year: 1975,
  durationMs: 354_000
}

/** Lo mínimo de un arreglo, aparte de su canción y su nombre. */
const ARRANGEMENT_DEFAULTS = {
  document: { schemaVersion: 1, measures: [] },
  schemaVersion: 1,
  createdAt: NOW.toISOString(),
  updatedAt: NOW.toISOString()
}

let connection: DatabaseConnection
let repository: SongsRepository
beforeEach(() => {
  connection = openTestDatabase()
  repository = createSongsRepository(connection.db, { now: () => NOW })
})
afterEach(() => {
  connection.close()
})

describe('createSongsRepository', () => {
  describe('deleteSong (SONA-50)', () => {
    it('borra la canción con su ficha, sus arreglos y sus tomas; las demás no cambian', () => {
      const { id } = repository.createOriginal(ORIGINAL)
      const other = repository.createOriginal({ ...ORIGINAL, title: 'Otra' })
      connection.db
        .insert(arrangements)
        .values([
          { songId: id, name: 'Sencillo', origin: 'created', ...ARRANGEMENT_DEFAULTS },
          { songId: other.id, name: 'Avanzado', origin: 'created', ...ARRANGEMENT_DEFAULTS }
        ])
        .run()
      expect(repository.deleteSong(id)).toBe(true)
      expect(repository.listLibrary().songs.map((song) => song.id)).toEqual([other.id])
      expect(connection.db.select().from(arrangements).all()).toMatchObject([{ name: 'Avanzado' }])
      const values = connection.db.select().from(songFieldValues).all()
      expect(values).toHaveLength(3)
      expect(values.every(({ songId }) => songId === other.id)).toBe(true)
    })

    it('se puede volver a añadir la misma grabación, y una que no existe da false', () => {
      const created = repository.createCoverFromRecording(RECORDING)
      if (created.status !== 'created') throw new Error('no se ha creado')
      expect(repository.deleteSong(created.song.id)).toBe(true)
      expect(repository.deleteSong(created.song.id)).toBe(false)
      expect(repository.createCoverFromRecording(RECORDING).status).toBe('created')
    })
  })

  describe('createCover (H-022)', () => {
    it('crea un cover con título y artista, sin MBID ni datos musicales', () => {
      const song = repository.createCover({ title: 'Canción de Cuna', artist: 'Ñandú Café' })
      expect(song).toEqual({
        id: expect.stringMatching(UUID) as string,
        kind: 'cover',
        title: 'Canción de Cuna',
        artist: 'Ñandú Café',
        key: null,
        timeSignature: null,
        tempo: null,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString()
      })
      const row = connection.db.select().from(songs).where(eq(songs.id, song.id)).get()
      expect(row).toMatchObject({
        mbid: null,
        titleNorm: 'cancion de cuna',
        artistNorm: 'nandu cafe',
        album: null,
        year: null
      })
      expect(connection.db.select().from(songFieldValues).all()).toEqual([])
    })

    it('no bloquea duplicados (H-020 CA3 queda fuera)', () => {
      const first = repository.createCover({ title: 'Song', artist: 'Band' })
      const second = repository.createCover({ title: 'Song', artist: 'Band' })
      expect(second.id).not.toBe(first.id)
      expect(connection.db.select().from(songs).all()).toHaveLength(2)
    })
  })

  describe('createOriginal (H-021)', () => {
    it('crea una composición sin artista y copia los valores a las columnas de songs', () => {
      const song = repository.createOriginal(ORIGINAL)
      expect(song).toEqual({
        id: expect.stringMatching(UUID) as string,
        kind: 'original',
        title: 'Nana para Lúa',
        artist: null,
        key: { tonic: 'Eb', mode: 'major' },
        timeSignature: { beats: 6, beatType: 8 },
        tempo: { bpm: 72.5 },
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString()
      })
      const row = connection.db.select().from(songs).where(eq(songs.id, song.id)).get()
      expect(row).toMatchObject({
        titleNorm: 'nana para lua',
        artistNorm: null,
        mbid: null,
        keyTonic: 'Eb',
        keyMode: 'major',
        tempoBpm: 72.5,
        timeBeats: 6,
        timeBeatType: 8
      })
    })

    it('guarda tonalidad, compás y tempo en song_field_values como introducidos por la autora', () => {
      const song = repository.createOriginal(ORIGINAL)
      const values = connection.db
        .select()
        .from(songFieldValues)
        .where(eq(songFieldValues.songId, song.id))
        .all()
      const common = {
        songId: song.id,
        provenanceKind: 'user',
        sourceName: null,
        sourceUrl: null,
        model: null,
        citations: null,
        confidence: null,
        isSelected: true,
        verifiedAt: null,
        userSelectedAt: null,
        fetchedAt: NOW.toISOString(),
        aiUsageId: null,
        locale: null
      }
      expect(values.map(({ id: _id, ...rest }) => rest)).toEqual(
        expect.arrayContaining([
          { ...common, field: 'key', value: { tonic: 'Eb', mode: 'major' } },
          { ...common, field: 'timeSignature', value: { beats: 6, beatType: 8 } },
          { ...common, field: 'tempo', value: { bpm: 72.5 } }
        ])
      )
      expect(values).toHaveLength(3)
    })

    it('todo o nada: si falla guardar un valor de la ficha, no queda la canción', () => {
      // Un trigger hace fallar la inserción en song_field_values, que va después de songs.
      connection.sqlite.exec(
        "create trigger fail_values before insert on song_field_values begin select raise(abort, 'boom'); end"
      )
      expect(() => repository.createOriginal(ORIGINAL)).toThrow()
      expect(connection.db.select().from(songs).all()).toEqual([])
      expect(connection.db.select().from(songFieldValues).all()).toEqual([])
    })
  })

  describe('createCoverFromRecording (H-020)', () => {
    it('crea el cover con MBID, álbum, año, duración y textos normalizados', () => {
      const result = repository.createCoverFromRecording(RECORDING)
      if (result.status !== 'created') throw new Error('Debería haberse creado')
      expect(result.song).toEqual({
        id: expect.stringMatching(UUID) as string,
        kind: 'cover',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        key: null,
        timeSignature: null,
        tempo: null,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString()
      })
      const row = connection.db.select().from(songs).where(eq(songs.id, result.song.id)).get()
      expect(row).toMatchObject({
        kind: 'cover',
        mbid: RECORDING.mbid,
        album: 'A Night at the Opera',
        year: 1975,
        durationMs: 354_000,
        titleNorm: 'bohemian rhapsody',
        artistNorm: 'queen'
      })
      // La cabecera no se guarda como valores de la ficha (ADR 0002 D1).
      expect(connection.db.select().from(songFieldValues).all()).toEqual([])
    })

    it('guarda null en álbum, año y duración si no se conocen', () => {
      const result = repository.createCoverFromRecording({
        ...RECORDING,
        album: null,
        year: null,
        durationMs: null
      })
      if (result.status !== 'created') throw new Error('Debería haberse creado')
      expect(
        connection.db.select().from(songs).where(eq(songs.id, result.song.id)).get()
      ).toMatchObject({ album: null, year: null, durationMs: null })
    })

    it('con un MBID ya en la librería no crea otra canción y devuelve la existente (CA3)', () => {
      const first = repository.createCoverFromRecording(RECORDING)
      if (first.status !== 'created') throw new Error('Debería haberse creado')
      const second = repository.createCoverFromRecording({ ...RECORDING, title: 'Otro título' })
      expect(second).toEqual({ status: 'exists', songId: first.song.id })
      expect(connection.db.select().from(songs).all()).toHaveLength(1)
      expect(connection.db.select().from(songs).get()).toMatchObject({ title: 'Bohemian Rhapsody' })
    })

    it('carrera: si otra escritura mete el mismo MBID justo antes de insertar, lo detecta el índice único', () => {
      // El trigger inserta la canción «de otro» antes de la inserción del
      // repositorio: es lo mismo que una escritura entre comprobar e insertar.
      const otherId = '30000000-0000-4000-8000-000000000001'
      connection.sqlite.exec(
        `create trigger concurrent_insert before insert on songs when new.id <> '${otherId}'
         begin
           insert into songs (id, kind, title, artist, mbid, title_norm, artist_norm, created_at, updated_at)
           values ('${otherId}', 'cover', 'Otra', 'Queen', new.mbid, 'otra', 'queen', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
         end`
      )
      expect(repository.createCoverFromRecording(RECORDING)).toEqual({
        status: 'exists',
        songId: otherId
      })
      expect(connection.db.select().from(songs).all()).toHaveLength(1)
    })

    it('no confunde con duplicados los covers a mano con el mismo título y artista', () => {
      const manual = repository.createCover({ title: 'Bohemian Rhapsody', artist: 'Queen' })
      const result = repository.createCoverFromRecording(RECORDING)
      expect(result.status).toBe('created')
      expect(repository.findSongIdsByMbids([RECORDING.mbid]).get(RECORDING.mbid)).not.toBe(
        manual.id
      )
    })

    it('otros errores de la BD se lanzan (no se tratan como duplicado)', () => {
      connection.sqlite.exec(
        "create trigger fail_songs before insert on songs begin select raise(abort, 'boom'); end"
      )
      expect(() => repository.createCoverFromRecording(RECORDING)).toThrow()
      expect(connection.db.select().from(songs).all()).toEqual([])
    })
  })

  describe('findSongIdsByMbids', () => {
    it('devuelve el id de cada MBID que está en la librería, y nada para el resto', () => {
      const created = repository.createCoverFromRecording(RECORDING)
      if (created.status !== 'created') throw new Error('Debería haberse creado')
      repository.createCover({ title: 'Sin MBID', artist: 'Band' })
      const missing = '3a8c1e2f-0000-4000-8000-000000000001'
      const found = repository.findSongIdsByMbids([RECORDING.mbid, missing, RECORDING.mbid])
      expect([...found]).toEqual([[RECORDING.mbid, created.song.id]])
    })

    it('sin MBID no consulta nada', () => {
      expect(repository.findSongIdsByMbids([]).size).toBe(0)
    })
  })

  describe('getSummary', () => {
    it('devuelve undefined si la canción no existe', () => {
      expect(repository.getSummary('0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b')).toBeUndefined()
    })

    it('devuelve la canción creada', () => {
      const created = repository.createOriginal(ORIGINAL)
      expect(repository.getSummary(created.id)).toEqual(created)
    })

    it('ignora valores desnormalizados que no cumplen el modelo (null en vez de datos falsos)', () => {
      const { id } = repository.createCover({ title: 'Song', artist: 'Band' })
      connection.db
        .update(songs)
        .set({ keyTonic: 'C', keyMode: 'weird', timeBeats: 4, timeBeatType: 3 })
        .where(eq(songs.id, id))
        .run()
      expect(repository.getSummary(id)).toMatchObject({ key: null, timeSignature: null })
    })
  })

  describe('listLibrary (H-010)', () => {
    /** Inserta una canción a mano, con id y fechas fijos. */
    function insertSong(id: string, title: string, updatedAt: string): void {
      connection.db
        .insert(songs)
        .values({
          id,
          kind: 'cover',
          title,
          artist: 'Band',
          titleNorm: normalizeForSearch(title),
          artistNorm: 'band',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt
        })
        .run()
    }

    /** Los arreglos aún no se crean desde la app (M2): se insertan en la tabla. */
    function insertArrangement(
      songId: string,
      values: {
        id: string
        name: string
        updatedAt: string
        origin?: 'created' | 'imported'
        keyTonic?: string | null
        keyMode?: string | null
      }
    ): void {
      connection.db
        .insert(arrangements)
        .values({
          songId,
          origin: 'created',
          document: { schemaVersion: 1, measures: [] },
          schemaVersion: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          ...values
        })
        .run()
    }

    const S1 = '10000000-0000-4000-8000-000000000001'
    const S2 = '10000000-0000-4000-8000-000000000002'
    const S3 = '10000000-0000-4000-8000-000000000003'
    const A1 = '20000000-0000-4000-8000-000000000001'
    const A2 = '20000000-0000-4000-8000-000000000002'
    const A3 = '20000000-0000-4000-8000-000000000003'
    const A4 = '20000000-0000-4000-8000-000000000004'

    it('sin canciones, devuelve una lista vacía', () => {
      expect(repository.listLibrary()).toEqual({ songs: [] })
    })

    it('devuelve las canciones como «Solo ficha», de la más reciente a la más antigua', () => {
      let clock = new Date('2026-12-07T10:00:00.000Z')
      const timed = createSongsRepository(connection.db, { now: () => clock })
      const cover = timed.createCover({ title: 'Clair de lune', artist: 'Claude Debussy' })
      clock = new Date('2026-12-07T11:00:00.000Z')
      const original = timed.createOriginal(ORIGINAL)
      clock = new Date('2026-12-06T09:00:00.000Z')
      const oldest = timed.createCover({ title: 'Antigua', artist: 'Band' })

      expect(timed.listLibrary()).toEqual({
        songs: [
          {
            id: original.id,
            kind: 'original',
            title: 'Nana para Lúa',
            artist: null,
            key: { tonic: 'Eb', mode: 'major' },
            arrangementCount: 0,
            lastEditedAt: '2026-12-07T11:00:00.000Z',
            arrangements: []
          },
          {
            id: cover.id,
            kind: 'cover',
            title: 'Clair de lune',
            artist: 'Claude Debussy',
            key: null,
            arrangementCount: 0,
            lastEditedAt: '2026-12-07T10:00:00.000Z',
            arrangements: []
          },
          expect.objectContaining({ id: oldest.id, lastEditedAt: '2026-12-06T09:00:00.000Z' })
        ]
      })
    })

    it('a igual fecha, desempata por título normalizado y luego por id', () => {
      const same = '2026-12-07T10:00:00.000Z'
      insertSong(S3, 'Zeta', same)
      insertSong(S2, 'bosque', same)
      insertSong('10000000-0000-4000-8000-00000000000b', 'Árbol', same)
      insertSong('10000000-0000-4000-8000-00000000000a', 'árbol', same)
      const order = repository.listLibrary().songs.map((song) => song.title)
      // Sin normalizar, «Zeta» y «Árbol» (mayúsculas, tilde) irían fuera de sitio.
      expect(order).toEqual(['árbol', 'Árbol', 'bosque', 'Zeta'])
    })

    it('devuelve los arreglos de cada canción (CA2) y la última edición incluye la de los arreglos', () => {
      insertSong(S1, 'Primera', '2026-12-01T00:00:00.000Z')
      insertSong(S2, 'Segunda', '2026-12-05T00:00:00.000Z')
      insertSong(S3, 'Tercera', '2026-12-09T00:00:00.000Z')
      // S1 es la canción más antigua, pero tiene el arreglo editado más recientemente.
      insertArrangement(S1, {
        id: A1,
        name: 'Sencillo',
        updatedAt: '2026-12-10T00:00:00.000Z',
        origin: 'imported',
        keyTonic: 'Db',
        keyMode: 'major'
      })
      insertArrangement(S1, { id: A2, name: 'Avanzado', updatedAt: '2026-12-02T00:00:00.000Z' })
      // El arreglo de S3 es más antiguo que su ficha: manda la ficha.
      insertArrangement(S3, { id: A3, name: 'Único', updatedAt: '2026-12-03T00:00:00.000Z' })

      const { songs: list } = repository.listLibrary()
      expect(list.map((song) => [song.id, song.lastEditedAt, song.arrangementCount])).toEqual([
        [S1, '2026-12-10T00:00:00.000Z', 2],
        [S3, '2026-12-09T00:00:00.000Z', 1],
        [S2, '2026-12-05T00:00:00.000Z', 0]
      ])
      expect(list[0]?.arrangements).toEqual([
        {
          id: A1,
          name: 'Sencillo',
          origin: 'imported',
          key: { tonic: 'Db', mode: 'major' },
          updatedAt: '2026-12-10T00:00:00.000Z'
        },
        {
          id: A2,
          name: 'Avanzado',
          origin: 'created',
          key: null,
          updatedAt: '2026-12-02T00:00:00.000Z'
        }
      ])
      expect(list[1]?.arrangements.map((arrangement) => arrangement.id)).toEqual([A3])
      expect(list[2]?.arrangements).toEqual([])
    })

    it('ordena los arreglos por última edición y desempata por nombre normalizado y id', () => {
      insertSong(S1, 'Canción', '2026-12-01T00:00:00.000Z')
      const same = '2026-12-05T00:00:00.000Z'
      insertArrangement(S1, { id: A4, name: 'Zeta', updatedAt: same })
      insertArrangement(S1, { id: A3, name: 'Énfasis', updatedAt: same })
      insertArrangement(S1, { id: A2, name: 'énfasis', updatedAt: same })
      insertArrangement(S1, { id: A1, name: 'Viejo', updatedAt: '2026-12-04T00:00:00.000Z' })
      const [song] = repository.listLibrary().songs
      expect(song?.arrangements.map((arrangement) => arrangement.id)).toEqual([A2, A3, A4, A1])
      expect(song?.lastEditedAt).toBe(same)
    })

    it('ignora tonalidades desnormalizadas no válidas (null en vez de datos falsos)', () => {
      insertSong(S1, 'Canción', '2026-12-01T00:00:00.000Z')
      connection.db.update(songs).set({ keyTonic: 'C', keyMode: 'weird' }).run()
      insertArrangement(S1, {
        id: A1,
        name: 'A',
        updatedAt: '2026-12-01T00:00:00.000Z',
        keyTonic: 'C'
      })
      const [song] = repository.listLibrary().songs
      expect(song?.key).toBeNull()
      expect(song?.arrangements[0]?.key).toBeNull()
    })

    it('al borrar una canción desaparecen sus arreglos de la librería', () => {
      insertSong(S1, 'Canción', '2026-12-01T00:00:00.000Z')
      insertSong(S2, 'Otra', '2026-12-02T00:00:00.000Z')
      insertArrangement(S1, { id: A1, name: 'A', updatedAt: '2026-12-01T00:00:00.000Z' })
      connection.db.delete(songs).where(eq(songs.id, S1)).run()
      expect(repository.listLibrary().songs.map((song) => [song.id, song.arrangements])).toEqual([
        [S2, []]
      ])
    })
  })
})
