import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SongSheetSchema } from '@shared/domain/songSheet'
import type { DatabaseConnection } from '../client'
import { arrangements, songFieldValues, songs } from '../schema'
import { openTestDatabase } from '../testDatabase'
import {
  createSongSheetRepository,
  type SongSheetRepository,
  type SourceValueToSave
} from './songSheet'
import { createSongsRepository, type SongsRepository } from './songs'

const CREATED = new Date('2026-12-07T10:00:00.000Z')
const LATER = new Date('2026-12-09T18:30:00.000Z')
const FETCHED_AT = '2026-12-08T09:00:00.000Z'
const MBID = 'b1a9c0e9-d987-4042-ae91-78d6a3267d69'
const GETSONGBPM_URL = 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L'

let connection: DatabaseConnection
let songsRepository: SongsRepository
let repository: SongSheetRepository
beforeEach(() => {
  connection = openTestDatabase()
  songsRepository = createSongsRepository(connection.db, { now: () => CREATED })
  repository = createSongSheetRepository(connection.db, { now: () => LATER })
})
afterEach(() => {
  connection.close()
})

function createCover(): string {
  const result = songsRepository.createCoverFromRecording({
    mbid: MBID,
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    album: 'A Night at the Opera',
    year: 1975,
    durationMs: 354_000
  })
  if (result.status !== 'created') throw new Error('no se ha creado')
  return result.song.id
}

function bpm(field: 'key' | 'tempo' | 'timeSignature', value: unknown): SourceValueToSave {
  return {
    field,
    value,
    sourceName: 'GetSongBPM',
    sourceUrl: GETSONGBPM_URL,
    fetchedAt: FETCHED_AT,
    citations: null,
    locale: null
  }
}

const LYRICS: SourceValueToSave = {
  field: 'lyrics',
  value: { plain: 'Is this the real life?', synced: null, instrumental: false },
  sourceName: 'LRCLIB',
  sourceUrl: 'https://lrclib.net/api/get/1',
  fetchedAt: FETCHED_AT,
  citations: null,
  locale: null
}

const CONTEXT: SourceValueToSave = {
  field: 'context.about',
  value: {
    text: 'Canción de Queen.',
    articleTitle: 'Bohemian Rhapsody',
    description: null,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
  },
  sourceName: 'Wikipedia',
  sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody',
  fetchedAt: FETCHED_AT,
  citations: [
    { url: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody', title: 'Bohemian Rhapsody' }
  ],
  locale: 'es'
}

function sheet(songId: string) {
  const value = repository.getSheet(songId)
  if (!value) throw new Error('sin ficha')
  // Lo que se lee cumple siempre el contrato.
  expect(SongSheetSchema.safeParse(value).success).toBe(true)
  return value
}

function songRow(songId: string) {
  return connection.db.select().from(songs).where(eq(songs.id, songId)).get()
}

/** Inserta un valor a mano (p. ej. de la autora o de la IA, que aún no tienen canal). */
function insertValue(
  songId: string,
  values: Partial<typeof songFieldValues.$inferInsert> &
    Pick<typeof songFieldValues.$inferInsert, 'field' | 'value' | 'provenanceKind'>
): string {
  const id = crypto.randomUUID()
  connection.db
    .insert(songFieldValues)
    .values({ id, songId, fetchedAt: FETCHED_AT, ...values })
    .run()
  return id
}

describe('createSongSheetRepository (SONA-35)', () => {
  describe('getSheet (H-030)', () => {
    it('un cover recién creado: cabecera completa, datos vacíos, sin arreglos y nunca consultado', () => {
      const id = createCover()
      expect(sheet(id)).toEqual({
        song: {
          id,
          kind: 'cover',
          title: 'Bohemian Rhapsody',
          artist: 'Queen',
          album: 'A Night at the Opera',
          year: 1975,
          durationMs: 354_000,
          mbid: MBID,
          musicBrainzUrl: `https://musicbrainz.org/recording/${MBID}`,
          createdAt: CREATED.toISOString(),
          updatedAt: CREATED.toISOString()
        },
        fields: { key: [], tempo: [], timeSignature: [], lyrics: [], 'context.about': [] },
        arrangements: [],
        sourceFetch: { status: 'never' }
      })
    })

    it('una composición: sus valores son de la autora y no se consulta a las fuentes', () => {
      const song = songsRepository.createOriginal({
        title: 'Nana',
        key: { tonic: 'Eb', mode: 'major' },
        timeSignature: { beats: 6, beatType: 8 },
        tempo: { bpm: 72 }
      })
      const result = sheet(song.id)
      expect(result.sourceFetch).toEqual({ status: 'notApplicable' })
      expect(result.song).toMatchObject({
        artist: null,
        album: null,
        mbid: null,
        musicBrainzUrl: null
      })
      expect(result.fields.key).toEqual([
        expect.objectContaining({
          value: { tonic: 'Eb', mode: 'major' },
          provenance: { kind: 'user' },
          isSelected: true,
          verifiedAt: null,
          obtainedAt: CREATED.toISOString()
        })
      ])
      expect(result.fields.tempo[0]?.value).toEqual({ bpm: 72 })
      expect(result.fields.timeSignature[0]?.value).toEqual({ beats: 6, beatType: 8 })
    })

    it('devuelve undefined si la canción no existe', () => {
      expect(repository.getSheet(crypto.randomUUID())).toBeUndefined()
    })

    it('incluye los arreglos de la canción (H-030 CA4), en el orden de la librería', () => {
      const id = createCover()
      for (const [name, updatedAt] of [
        ['Sencillo', '2026-12-08T10:00:00.000Z'],
        ['Avanzado', '2026-12-09T10:00:00.000Z']
      ] as const) {
        connection.db
          .insert(arrangements)
          .values({
            songId: id,
            name,
            origin: 'created',
            document: {},
            schemaVersion: 1,
            keyTonic: 'D',
            keyMode: 'major',
            updatedAt
          })
          .run()
      }
      expect(sheet(id).arrangements.map((a) => [a.name, a.key])).toEqual([
        ['Avanzado', { tonic: 'D', mode: 'major' }],
        ['Sencillo', { tonic: 'D', mode: 'major' }]
      ])
    })

    it('omite los valores que no cumplen el esquema de su dato', () => {
      const id = createCover()
      insertValue(id, {
        field: 'key',
        value: { tonic: 'Mib' },
        provenanceKind: 'source',
        sourceName: 'GetSongBPM'
      })
      insertValue(id, { field: 'tempo', value: { bpm: 90 }, provenanceKind: 'ai', model: null })
      expect(sheet(id).fields.key).toEqual([])
      expect(sheet(id).fields.tempo).toEqual([])
    })
  })

  describe('saveSourceValues (H-031)', () => {
    it('guarda cada valor con su procedencia y elige el primero de cada dato', () => {
      const id = createCover()
      expect(
        repository.saveSourceValues(id, [
          bpm('key', { tonic: 'Bb', mode: 'major' }),
          bpm('tempo', { bpm: 72 }),
          bpm('timeSignature', { beats: 4, beatType: 4 })
        ])
      ).toBe(true)
      expect(repository.saveSourceValues(id, [LYRICS])).toBe(true)
      expect(repository.saveSourceValues(id, [CONTEXT])).toBe(true)

      const result = sheet(id)
      expect(result.fields.key).toEqual([
        {
          id: expect.any(String) as string,
          value: { tonic: 'Bb', mode: 'major' },
          provenance: { kind: 'source', sourceName: 'GetSongBPM', sourceUrl: GETSONGBPM_URL },
          citations: null,
          confidence: null,
          locale: null,
          isSelected: true,
          verifiedAt: null,
          obtainedAt: FETCHED_AT
        }
      ])
      expect(result.fields.lyrics[0]).toMatchObject({
        provenance: { kind: 'source', sourceName: 'LRCLIB' },
        isSelected: true
      })
      // El contexto trae su fuente enlazada y su idioma (H-031 CA3, ADR 0012 D10).
      expect(result.fields['context.about'][0]).toMatchObject({
        provenance: {
          kind: 'source',
          sourceName: 'Wikipedia',
          sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody'
        },
        citations: CONTEXT.citations,
        locale: 'es',
        isSelected: true
      })
    })

    it('copia los elegidos de tonalidad, tempo y compás a songs sin cambiar la última edición', () => {
      const id = createCover()
      repository.saveSourceValues(id, [
        bpm('key', { tonic: 'Bb', mode: 'major' }),
        bpm('tempo', { bpm: 72 }),
        bpm('timeSignature', { beats: 4, beatType: 4 })
      ])
      expect(songRow(id)).toMatchObject({
        keyTonic: 'Bb',
        keyMode: 'major',
        tempoBpm: 72,
        timeBeats: 4,
        timeBeatType: 4,
        updatedAt: CREATED.toISOString()
      })
      // La librería ve la tonalidad.
      expect(songsRepository.listLibrary().songs[0]?.key).toEqual({ tonic: 'Bb', mode: 'major' })
    })

    it('volver a consultar: un valor idéntico no se duplica, se actualiza su procedencia', () => {
      const id = createCover()
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Bb', mode: 'major' })])
      const [first] = sheet(id).fields.key
      repository.saveSourceValues(id, [
        { ...bpm('key', { mode: 'major', tonic: 'Bb' }), fetchedAt: '2026-12-10T08:00:00.000Z' }
      ])
      expect(sheet(id).fields.key).toEqual([{ ...first, obtainedAt: '2026-12-10T08:00:00.000Z' }])
    })

    it('volver a consultar: un valor distinto sustituye al anterior de esa fuente si no estaba elegido ni verificado', () => {
      const id = createCover()
      const userId = insertValue(id, {
        field: 'key',
        value: { tonic: 'A', mode: 'major' },
        provenanceKind: 'user',
        isSelected: true
      })
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Bb', mode: 'major' })])
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Eb', mode: 'major' })])
      const values = sheet(id).fields.key
      expect(values.map((v) => [v.value.tonic, v.provenance.kind, v.isSelected])).toEqual([
        ['A', 'user', true],
        ['Eb', 'source', false]
      ])
      expect(values[0]?.id).toBe(userId)
    })

    it('volver a consultar: un valor elegido automáticamente se sustituye y el nuevo queda elegido', () => {
      const id = createCover()
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Bb', mode: 'major' })])
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Eb', mode: 'major' })])
      const { key } = sheet(id).fields
      expect(key.map((v) => [v.value.tonic, v.isSelected])).toEqual([['Eb', true]])
      // Columnas copiadas al día, sin tocar la última edición (elección automática).
      expect(songRow(id)).toMatchObject({ keyTonic: 'Eb', updatedAt: CREATED.toISOString() })
    })

    it('volver a consultar: un valor elegido por la autora o verificado se conserva (H-032 CA2)', () => {
      const id = createCover()
      repository.saveSourceValues(id, [
        bpm('key', { tonic: 'Bb', mode: 'major' }),
        bpm('tempo', { bpm: 72 })
      ])
      // La autora elige la tonalidad (la que ya estaba) y verifica el tempo.
      const keyId = sheet(id).fields.key[0]?.id ?? ''
      expect(repository.selectFieldValue(id, keyId)).toBe('selected')
      const tempoId = sheet(id).fields.tempo[0]?.id ?? ''
      connection.db
        .update(songFieldValues)
        .set({ verifiedAt: LATER.toISOString() })
        .where(eq(songFieldValues.id, tempoId))
        .run()

      repository.saveSourceValues(id, [
        bpm('key', { tonic: 'F', mode: 'major' }),
        bpm('tempo', { bpm: 144 })
      ])
      const { key, tempo } = sheet(id).fields
      expect(key.map((v) => [v.value.tonic, v.isSelected])).toEqual([
        ['Bb', true],
        ['F', false]
      ])
      // El verificado tiene prioridad sobre el valor nuevo sin verificar.
      expect(tempo.map((v) => [v.value.bpm, v.isSelected, v.verifiedAt])).toEqual([
        [72, true, LATER.toISOString()],
        [144, false, null]
      ])
      expect(songRow(id)).toMatchObject({ keyTonic: 'Bb', tempoBpm: 72 })
    })

    it('si las fuentes no coinciden, guarda todos los valores y elige el de la fuente prioritaria (H-031 CA2)', () => {
      const id = createCover()
      // Otra fuente (simulada con MusicBrainz) da otra tonalidad.
      repository.saveSourceValues(id, [
        {
          ...bpm('key', { tonic: 'Bb', mode: 'major' }),
          sourceName: 'MusicBrainz',
          sourceUrl: null
        }
      ])
      repository.saveSourceValues(id, [bpm('key', { tonic: 'Eb', mode: 'major' })])
      const { key } = sheet(id).fields
      expect(key.map((v) => [v.value.tonic, v.provenance, v.isSelected])).toEqual([
        ['Eb', { kind: 'source', sourceName: 'GetSongBPM', sourceUrl: GETSONGBPM_URL }, true],
        ['Bb', { kind: 'source', sourceName: 'MusicBrainz', sourceUrl: null }, false]
      ])
      expect(songRow(id)).toMatchObject({ keyTonic: 'Eb', updatedAt: CREATED.toISOString() })
    })

    it('un valor de la IA elegido automáticamente deja paso a una fuente que llega después', () => {
      const id = createCover()
      insertValue(id, {
        field: 'tempo',
        value: { bpm: 100 },
        provenanceKind: 'ai',
        model: 'claude-sonnet-5-5',
        isSelected: true
      })
      repository.saveSourceValues(id, [bpm('tempo', { bpm: 120 })])
      expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
        [120, true],
        [100, false]
      ])
      expect(songRow(id)).toMatchObject({ tempoBpm: 120, updatedAt: CREATED.toISOString() })
    })

    it('un valor de la IA elegido por la autora no deja paso a la fuente', () => {
      const id = createCover()
      insertValue(id, {
        field: 'tempo',
        value: { bpm: 100 },
        provenanceKind: 'ai',
        model: 'claude-sonnet-5-5',
        isSelected: true,
        userSelectedAt: LATER.toISOString()
      })
      repository.saveSourceValues(id, [bpm('tempo', { bpm: 120 })])
      expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
        [100, true],
        [120, false]
      ])
    })

    it('elección estable: un valor de igual rango no desplaza al elegido', () => {
      const id = createCover()
      repository.saveSourceValues(id, [LYRICS])
      const [first] = sheet(id).fields.lyrics
      // Otro valor de una fuente de igual rango, más antiguo, que llega después.
      insertValue(id, {
        field: 'lyrics',
        value: { plain: 'Otra letra', synced: null, instrumental: false },
        provenanceKind: 'source',
        sourceName: 'LRCLIB',
        fetchedAt: '2026-01-01T00:00:00.000Z'
      })
      repository.saveSourceValues(id, [LYRICS])
      expect(sheet(id).fields.lyrics.find((v) => v.isSelected)?.id).toBe(first?.id)
    })

    it('prioridad al elegir: la autora, lo verificado, las fuentes y la IA', () => {
      const id = createCover()
      insertValue(id, {
        field: 'tempo',
        value: { bpm: 100 },
        provenanceKind: 'ai',
        model: 'claude-sonnet-5-5'
      })
      insertValue(id, {
        field: 'tempo',
        value: { bpm: 110 },
        provenanceKind: 'ai',
        model: 'claude-sonnet-5-5',
        verifiedAt: LATER.toISOString()
      })
      repository.saveSourceValues(id, [bpm('tempo', { bpm: 120 })])
      expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
        [110, true],
        [120, false],
        [100, false]
      ])
      expect(sheet(id).fields.tempo[2]?.provenance).toEqual({
        kind: 'ai',
        model: 'claude-sonnet-5-5'
      })
    })

    it('no guarda valores que no cumplen el esquema del dato', () => {
      const id = createCover()
      repository.saveSourceValues(id, [
        bpm('tempo', { bpm: 0 }),
        bpm('key', { tonic: 'Bb', mode: 'major' })
      ])
      expect(sheet(id).fields.tempo).toEqual([])
      expect(sheet(id).fields.key).toHaveLength(1)
    })

    it('si la canción no existe, no guarda nada y devuelve false', () => {
      expect(repository.saveSourceValues(crypto.randomUUID(), [LYRICS])).toBe(false)
      expect(connection.db.select().from(songFieldValues).all()).toEqual([])
    })
  })

  describe('finishSourceFetch', () => {
    it('guarda la fecha y los fallos por fuente, sin cambiar la última edición', () => {
      const id = createCover()
      const failures = [
        { source: 'GetSongBPM', code: 'NO_API_KEY', retryAfterMs: null },
        { source: 'LRCLIB', code: 'RATE_LIMITED', retryAfterMs: 2000 }
      ] as const
      expect(repository.finishSourceFetch(id, FETCHED_AT, failures)).toBe(true)
      expect(sheet(id).sourceFetch).toEqual({
        status: 'done',
        completedAt: FETCHED_AT,
        failures
      })
      expect(sheet(id).song.updatedAt).toBe(CREATED.toISOString())
      expect(repository.finishSourceFetch(crypto.randomUUID(), FETCHED_AT, [])).toBe(false)
    })
  })

  describe('selectFieldValue (H-031 CA2)', () => {
    it('elige otro valor, actualiza las columnas de songs y la última edición', () => {
      const id = createCover()
      repository.saveSourceValues(id, [
        { ...bpm('key', { tonic: 'Bb', mode: 'major' }), sourceName: 'MusicBrainz' }
      ])
      repository.saveSourceValues(id, [bpm('key', { tonic: 'G', mode: 'minor' })])
      // Elegido automáticamente: G (GetSongBPM). La autora elige Si♭.
      const other = sheet(id).fields.key.find((v) => !v.isSelected)
      expect(other?.value.tonic).toBe('Bb')
      expect(repository.selectFieldValue(id, other?.id ?? '')).toBe('selected')

      const { key } = sheet(id).fields
      expect(key.map((v) => [v.value.tonic, v.isSelected])).toEqual([
        ['Bb', true],
        ['G', false]
      ])
      expect(songRow(id)).toMatchObject({
        keyTonic: 'Bb',
        keyMode: 'major',
        updatedAt: LATER.toISOString()
      })
      expect(songsRepository.listLibrary().songs[0]).toMatchObject({
        key: { tonic: 'Bb', mode: 'major' },
        lastEditedAt: LATER.toISOString()
      })
      const marks = connection.db
        .select({ id: songFieldValues.id, userSelectedAt: songFieldValues.userSelectedAt })
        .from(songFieldValues)
        .all()
      expect(marks.filter((m) => m.userSelectedAt !== null)).toEqual([
        { id: other?.id, userSelectedAt: LATER.toISOString() }
      ])
      // Elegir después otro valor quita la marca del anterior.
      const g = key.find((v) => v.value.tonic === 'G')?.id ?? ''
      expect(repository.selectFieldValue(id, g)).toBe('selected')
      const after = connection.db
        .select({ id: songFieldValues.id, userSelectedAt: songFieldValues.userSelectedAt })
        .from(songFieldValues)
        .all()
      expect(after.filter((m) => m.userSelectedAt !== null).map((m) => m.id)).toEqual([g])
    })

    it('elegir a mano el elegido automáticamente lo fija; repetirlo no cambia nada', () => {
      const id = createCover()
      repository.saveSourceValues(id, [LYRICS])
      const [lyrics] = sheet(id).fields.lyrics
      expect(repository.selectFieldValue(id, lyrics?.id ?? '')).toBe('selected')
      expect(songRow(id)?.updatedAt).toBe(LATER.toISOString())
      expect(repository.selectFieldValue(id, lyrics?.id ?? '')).toBe('unchanged')
    })

    it('un valor de otra canción o que no existe es notFound', () => {
      const id = createCover()
      const other = songsRepository.createCover({ title: 'Otra', artist: 'Otro' }).id
      repository.saveSourceValues(other, [LYRICS])
      const [lyrics] = sheet(other).fields.lyrics
      expect(repository.selectFieldValue(id, lyrics?.id ?? '')).toBe('notFound')
      expect(repository.selectFieldValue(id, crypto.randomUUID())).toBe('notFound')
      expect(sheet(other).fields.lyrics[0]?.isSelected).toBe(true)
    })
  })
})
