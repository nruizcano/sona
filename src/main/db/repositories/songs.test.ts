import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CreateOriginalInput } from '@shared/domain/song'
import type { DatabaseConnection } from '../client'
import { songFieldValues, songs } from '../schema'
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
})
