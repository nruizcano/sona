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

/** Un segundo cover a mano (sin MBID). */
function createCover2(): string {
  return songsRepository.createCover({ title: 'Somebody to Love', artist: 'Queen' }).id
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
  expect(SongSheetSchema.safeParse({ ...value, aiGenerations: [] }).success).toBe(true)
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
        fields: {
          key: [],
          tempo: [],
          timeSignature: [],
          melodyRange: [],
          chords: [],
          lyrics: [],
          'context.about': [],
          'context.composition': [],
          'context.trivia': []
        },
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

    it('ámbito de la melodía (H-037): lo devuelve, y omite uno invertido o fuera del piano', () => {
      const [valid, inverted, outside] = [createCover(), createCover2(), createCover2()]
      const range = (songId: string, value: unknown) => {
        insertValue(songId, { field: 'melodyRange', value, provenanceKind: 'user' })
        return sheet(songId).fields.melodyRange.map((v) => v.value)
      }
      expect(range(valid, { lowest: 57, highest: 76 })).toEqual([{ lowest: 57, highest: 76 }])
      expect(range(inverted, { lowest: 76, highest: 57 })).toEqual([])
      expect(range(outside, { lowest: 20, highest: 57 })).toEqual([])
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

  describe('corregir la ficha (SONA-36, H-032)', () => {
    const EVEN_LATER = new Date('2026-12-10T08:00:00.000Z')

    function tempo(bpmValue: number): SourceValueToSave {
      return bpm('tempo', { bpm: bpmValue })
    }

    function userRows(songId: string) {
      return connection.db
        .select()
        .from(songFieldValues)
        .where(eq(songFieldValues.songId, songId))
        .all()
        .filter((row) => row.provenanceKind === 'user')
    }

    function createOriginal(): string {
      return songsRepository.createOriginal({
        title: 'Nana',
        key: { tonic: 'Eb', mode: 'major' },
        timeSignature: { beats: 6, beatType: 8 },
        tempo: { bpm: 72 }
      }).id
    }

    describe('editFieldValue (CA1-CA2)', () => {
      it('en un dato vacío crea el valor de la autora, elegido, y sincroniza las columnas', () => {
        const id = createCover()
        expect(
          repository.editFieldValue(id, { field: 'tempo', value: { bpm: 70 }, locale: null })
        ).toBe('saved')
        expect(sheet(id).fields.tempo).toEqual([
          {
            id: expect.any(String) as string,
            value: { bpm: 70 },
            provenance: { kind: 'user' },
            citations: null,
            confidence: null,
            locale: null,
            isSelected: true,
            verifiedAt: null,
            obtainedAt: LATER.toISOString()
          }
        ])
        expect(userRows(id)[0]?.userSelectedAt).toBe(LATER.toISOString())
        expect(songRow(id)).toMatchObject({ tempoBpm: 70, updatedAt: LATER.toISOString() })
        expect(songsRepository.listLibrary().songs[0]?.lastEditedAt).toBe(LATER.toISOString())
      })

      it('los valores de las fuentes se conservan como alternativas', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144), bpm('key', { tonic: 'Bb', mode: 'major' })])
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        expect(
          sheet(id).fields.tempo.map((v) => [v.value.bpm, v.provenance.kind, v.isSelected])
        ).toEqual([
          [72, 'user', true],
          [144, 'source', false]
        ])
        // Los demás datos no cambian.
        expect(sheet(id).fields.key[0]).toMatchObject({ isSelected: true })
        expect(songRow(id)).toMatchObject({ tempoBpm: 72, keyTonic: 'Bb' })
      })

      it('editar dos veces deja un solo valor de la autora (mismo id, valor nuevo)', () => {
        const id = createCover()
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 70 }, locale: null })
        const [first] = userRows(id)
        const later = createSongSheetRepository(connection.db, { now: () => EVEN_LATER })
        expect(later.editFieldValue(id, { field: 'tempo', value: { bpm: 71 }, locale: null })).toBe(
          'saved'
        )
        const rows = userRows(id)
        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
          id: first?.id,
          value: { bpm: 71 },
          fetchedAt: EVEN_LATER.toISOString(),
          isSelected: true
        })
        expect(songRow(id)).toMatchObject({ tempoBpm: 71, updatedAt: EVEN_LATER.toISOString() })
      })

      it('el mismo valor ya elegido no cambia nada (ni la última edición)', () => {
        const id = createCover()
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 70 }, locale: null })
        const later = createSongSheetRepository(connection.db, { now: () => EVEN_LATER })
        expect(later.editFieldValue(id, { field: 'tempo', value: { bpm: 70 }, locale: null })).toBe(
          'unchanged'
        )
        expect(songRow(id)?.updatedAt).toBe(LATER.toISOString())
      })

      it('si la autora había elegido otro valor, editar elige el suyo', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        const source = sheet(id).fields.tempo.find((v) => v.provenance.kind === 'source')
        repository.selectFieldValue(id, source?.id ?? '')
        expect(songRow(id)?.tempoBpm).toBe(144)
        // Mismo valor que ya tenía, pero no estaba elegido: se elige.
        expect(
          repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        ).toBe('saved')
        expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [72, true],
          [144, false]
        ])
        const marks = connection.db.select().from(songFieldValues).all()
        expect(marks.filter((m) => m.userSelectedAt !== null)).toHaveLength(1)
        expect(songRow(id)?.tempoBpm).toBe(72)
      })

      it('un texto de contexto se guarda con su idioma y sin datos de fuente', () => {
        const id = createCover()
        repository.saveSourceValues(id, [CONTEXT])
        const context = {
          text: 'Mi lectura de la canción.',
          articleTitle: null,
          description: null,
          license: null,
          licenseUrl: null
        }
        repository.editFieldValue(id, { field: 'context.about', value: context, locale: 'en-GB' })
        const [mine, wikipedia] = sheet(id).fields['context.about']
        expect(mine).toMatchObject({
          value: context,
          provenance: { kind: 'user' },
          locale: 'en-GB',
          citations: null,
          isSelected: true
        })
        expect(wikipedia).toMatchObject({ provenance: { kind: 'source' }, isSelected: false })
        // El contexto no tiene columna copiada, pero editar es una edición de la ficha.
        expect(songRow(id)?.updatedAt).toBe(LATER.toISOString())
      })

      it('en una composición sustituye el valor introducido al crearla', () => {
        const id = createOriginal()
        expect(
          repository.editFieldValue(id, {
            field: 'key',
            value: { tonic: 'D', mode: 'minor' },
            locale: null
          })
        ).toBe('saved')
        const { key, tempo: tempos } = sheet(id).fields
        expect(key).toHaveLength(1)
        expect(key[0]).toMatchObject({
          value: { tonic: 'D', mode: 'minor' },
          provenance: { kind: 'user' },
          isSelected: true
        })
        expect(tempos[0]?.value).toEqual({ bpm: 72 })
        expect(songRow(id)).toMatchObject({
          keyTonic: 'D',
          keyMode: 'minor',
          tempoBpm: 72,
          updatedAt: LATER.toISOString()
        })
      })

      it('el mismo valor de creación de una composición, no elegido por la autora, se fija como suyo', () => {
        const id = createOriginal()
        expect(userRows(id).every((row) => row.userSelectedAt === null)).toBe(true)
        expect(
          repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        ).toBe('saved')
        const tempoRows = userRows(id).filter((row) => row.field === 'tempo')
        expect(tempoRows).toHaveLength(1)
        expect(tempoRows[0]).toMatchObject({
          value: { bpm: 72 },
          isSelected: true,
          userSelectedAt: LATER.toISOString()
        })
        expect(songRow(id)).toMatchObject({ tempoBpm: 72, updatedAt: LATER.toISOString() })
        // Ahora sí: repetirlo no cambia nada.
        expect(
          repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        ).toBe('unchanged')
      })

      it('una canción que no existe es notFound y no guarda nada', () => {
        expect(
          repository.editFieldValue(crypto.randomUUID(), {
            field: 'tempo',
            value: { bpm: 70 },
            locale: null
          })
        ).toBe('notFound')
        expect(connection.db.select().from(songFieldValues).all()).toEqual([])
      })

      it('volver a consultar con otro tempo no cambia el de la autora: la fuente queda como alternativa (CA2)', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        // Nueva consulta: GetSongBPM da otro tempo (sustituye a su valor anterior).
        repository.saveSourceValues(id, [{ ...tempo(140), fetchedAt: EVEN_LATER.toISOString() }])
        expect(
          sheet(id).fields.tempo.map((v) => [v.value.bpm, v.provenance.kind, v.isSelected])
        ).toEqual([
          [72, 'user', true],
          [140, 'source', false]
        ])
        expect(songRow(id)).toMatchObject({ tempoBpm: 72, updatedAt: LATER.toISOString() })
      })

      it('letra (SONA-37): la de la autora queda elegida, sin idioma, y LRCLIB no la sobrescribe ni la duplica', () => {
        const id = createCover()
        const mine = { plain: 'Mi letra\nsegunda línea', synced: null, instrumental: false }
        expect(repository.editFieldValue(id, { field: 'lyrics', value: mine, locale: null })).toBe(
          'saved'
        )
        // Volver a consultar: LRCLIB da su letra dos veces (idéntica la segunda).
        repository.saveSourceValues(id, [LYRICS])
        repository.saveSourceValues(id, [LYRICS])
        expect(
          sheet(id).fields.lyrics.map((v) => [v.value, v.provenance.kind, v.isSelected, v.locale])
        ).toEqual([
          [mine, 'user', true, null],
          [LYRICS.value, 'source', false, null]
        ])
        // Una letra distinta de LRCLIB sustituye a la anterior de LRCLIB, no a la mía.
        const other = { ...LYRICS, value: { plain: 'Otra', synced: null, instrumental: false } }
        repository.saveSourceValues(id, [other])
        expect(sheet(id).fields.lyrics.map((v) => [v.value.plain, v.isSelected])).toEqual([
          [mine.plain, true],
          ['Otra', false]
        ])
        // Marcar instrumental reescribe el mismo valor de la autora.
        const instrumental = { plain: null, synced: null, instrumental: true }
        repository.editFieldValue(id, { field: 'lyrics', value: instrumental, locale: null })
        expect(userRows(id).map((row) => row.value)).toEqual([instrumental])
        // La letra no toca las columnas copiadas en `songs`.
        expect(songRow(id)).toMatchObject({ keyTonic: null, tempoBpm: null, timeBeats: null })
      })
    })

    describe('removeFieldEdit', () => {
      it('borra el valor de la autora y vuelve a elegir automáticamente', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        const later = createSongSheetRepository(connection.db, { now: () => EVEN_LATER })
        expect(later.removeFieldEdit(id, 'tempo')).toBe('removed')
        expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [144, true]
        ])
        expect(userRows(id)).toEqual([])
        expect(songRow(id)).toMatchObject({ tempoBpm: 144, updatedAt: EVEN_LATER.toISOString() })
      })

      it('sin otros valores, el dato queda vacío', () => {
        const id = createCover()
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        expect(repository.removeFieldEdit(id, 'tempo')).toBe('removed')
        expect(sheet(id).fields.tempo).toEqual([])
        expect(songRow(id)?.tempoBpm).toBeNull()
      })

      it('si la autora había elegido otro valor, se respeta', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        insertValue(id, {
          field: 'tempo',
          value: { bpm: 140 },
          provenanceKind: 'ai',
          model: 'claude-sonnet-5-5'
        })
        repository.editFieldValue(id, { field: 'tempo', value: { bpm: 72 }, locale: null })
        const ai = sheet(id).fields.tempo.find((v) => v.provenance.kind === 'ai')
        repository.selectFieldValue(id, ai?.id ?? '')
        repository.removeFieldEdit(id, 'tempo')
        expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [140, true],
          [144, false]
        ])
      })

      it('sin edición de la autora no cambia nada; canción inexistente es notFound', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        expect(repository.removeFieldEdit(id, 'tempo')).toBe('unchanged')
        expect(songRow(id)?.updatedAt).toBe(CREATED.toISOString())
        expect(repository.removeFieldEdit(crypto.randomUUID(), 'tempo')).toBe('notFound')
      })
    })

    describe('setValueVerified (CA3)', () => {
      it('marca un valor como verificado sin cambiarlo y lo desmarca', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        const [before] = sheet(id).fields.tempo
        expect(repository.setValueVerified(id, before?.id ?? '', true)).toBe('changed')
        const [verified] = sheet(id).fields.tempo
        expect(verified).toEqual({ ...before, verifiedAt: LATER.toISOString() })
        expect(songRow(id)?.updatedAt).toBe(LATER.toISOString())

        const later = createSongSheetRepository(connection.db, { now: () => EVEN_LATER })
        expect(later.setValueVerified(id, before?.id ?? '', true)).toBe('unchanged')
        expect(sheet(id).fields.tempo[0]?.verifiedAt).toBe(LATER.toISOString())
        expect(later.setValueVerified(id, before?.id ?? '', false)).toBe('changed')
        expect(sheet(id).fields.tempo[0]).toEqual(before)
        expect(songRow(id)?.updatedAt).toBe(EVEN_LATER.toISOString())
        expect(later.setValueVerified(id, before?.id ?? '', false)).toBe('unchanged')
      })

      it('lo verificado gana a las fuentes en la elección automática; al desverificar, vuelve la fuente', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        const aiId = insertValue(id, {
          field: 'tempo',
          value: { bpm: 72 },
          provenanceKind: 'ai',
          model: 'claude-sonnet-5-5'
        })
        expect(songRow(id)?.tempoBpm).toBe(144)
        repository.setValueVerified(id, aiId, true)
        expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [72, true],
          [144, false]
        ])
        expect(songRow(id)?.tempoBpm).toBe(72)
        repository.setValueVerified(id, aiId, false)
        expect(sheet(id).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [144, true],
          [72, false]
        ])
        expect(songRow(id)?.tempoBpm).toBe(144)
      })

      it('no cambia la elección de la autora ni pasa por delante de su valor', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144)])
        const aiId = insertValue(id, {
          field: 'tempo',
          value: { bpm: 72 },
          provenanceKind: 'ai',
          model: 'claude-sonnet-5-5'
        })
        const source = sheet(id).fields.tempo.find((v) => v.provenance.kind === 'source')
        repository.selectFieldValue(id, source?.id ?? '')
        repository.setValueVerified(id, aiId, true)
        expect(songRow(id)?.tempoBpm).toBe(144)

        const other = createCover2()
        repository.saveSourceValues(other, [tempo(144)])
        repository.editFieldValue(other, { field: 'tempo', value: { bpm: 70 }, locale: null })
        const otherSource = sheet(other).fields.tempo.find((v) => v.provenance.kind === 'source')
        repository.setValueVerified(other, otherSource?.id ?? '', true)
        expect(sheet(other).fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
          [70, true],
          [144, false]
        ])
      })

      it('un valor de la autora no se verifica; uno de otra canción es notFound', () => {
        const id = createOriginal()
        const [mine] = sheet(id).fields.tempo
        expect(repository.setValueVerified(id, mine?.id ?? '', true)).toBe('userValue')
        expect(sheet(id).fields.tempo[0]?.verifiedAt).toBeNull()
        expect(songRow(id)?.updatedAt).toBe(CREATED.toISOString())

        const cover = createCover()
        repository.saveSourceValues(cover, [tempo(144)])
        const [theirs] = sheet(cover).fields.tempo
        expect(repository.setValueVerified(id, theirs?.id ?? '', true)).toBe('notFound')
        expect(repository.setValueVerified(id, crypto.randomUUID(), true)).toBe('notFound')
        expect(sheet(cover).fields.tempo[0]?.verifiedAt).toBeNull()
      })

      it('lo verificado se conserva al volver a consultar, con el mismo valor o con otro (CA2)', () => {
        const id = createCover()
        repository.saveSourceValues(id, [tempo(144), bpm('key', { tonic: 'Bb', mode: 'major' })])
        const [tempoValue] = sheet(id).fields.tempo
        const [keyValue] = sheet(id).fields.key
        repository.setValueVerified(id, tempoValue?.id ?? '', true)
        repository.setValueVerified(id, keyValue?.id ?? '', true)
        // Nueva consulta: mismo tempo, otra tonalidad.
        repository.saveSourceValues(id, [
          { ...tempo(144), fetchedAt: EVEN_LATER.toISOString() },
          {
            ...bpm('key', { tonic: 'F', mode: 'major' }),
            fetchedAt: EVEN_LATER.toISOString()
          }
        ])
        const after = sheet(id).fields
        expect(after.tempo).toEqual([
          expect.objectContaining({
            id: tempoValue?.id,
            verifiedAt: LATER.toISOString(),
            isSelected: true,
            obtainedAt: EVEN_LATER.toISOString()
          })
        ])
        expect(after.key.map((v) => [v.value.tonic, v.verifiedAt !== null, v.isSelected])).toEqual([
          ['Bb', true, true],
          ['F', false, false]
        ])
      })
    })

    describe('updateHeader (CA1)', () => {
      it('corrige título, artista, álbum y año de un cover sin tocar el MBID ni la duración', () => {
        const id = createCover()
        expect(
          repository.updateHeader(id, {
            title: 'Bohemian Rhapsody (Remastered)',
            artist: 'Queen',
            album: null,
            year: 2011
          })
        ).toBe('updated')
        expect(sheet(id).song).toMatchObject({
          title: 'Bohemian Rhapsody (Remastered)',
          artist: 'Queen',
          album: null,
          year: 2011,
          durationMs: 354_000,
          mbid: MBID,
          updatedAt: LATER.toISOString()
        })
        expect(songRow(id)).toMatchObject({
          titleNorm: 'bohemian rhapsody (remastered)',
          artistNorm: 'queen'
        })
        // La búsqueda de la librería usa los nuevos datos normalizados.
        expect(repository.getFactsTarget(id)).toMatchObject({
          title: 'Bohemian Rhapsody (Remastered)',
          album: null
        })
      })

      it('una composición: sin artista; con álbum y año', () => {
        const id = createOriginal()
        expect(
          repository.updateHeader(id, {
            title: 'Canción de cuna',
            artist: null,
            album: 'Maquetas',
            year: 2026
          })
        ).toBe('updated')
        expect(sheet(id).song).toMatchObject({
          kind: 'original',
          title: 'Canción de cuna',
          artist: null,
          album: 'Maquetas',
          year: 2026
        })
        expect(songRow(id)).toMatchObject({ titleNorm: 'cancion de cuna', artistNorm: null })
      })

      it('rechaza un cover sin artista y una composición con artista', () => {
        const cover = createCover()
        const original = createOriginal()
        const header = { title: 'Otra', album: null, year: null }
        expect(repository.updateHeader(cover, { ...header, artist: null })).toBe('artistMismatch')
        expect(repository.updateHeader(original, { ...header, artist: 'Yo' })).toBe(
          'artistMismatch'
        )
        expect(sheet(cover).song.title).toBe('Bohemian Rhapsody')
        expect(sheet(original).song.title).toBe('Nana')
      })

      it('los mismos datos no cambian nada; canción inexistente es notFound', () => {
        const id = createCover()
        expect(
          repository.updateHeader(id, {
            title: 'Bohemian Rhapsody',
            artist: 'Queen',
            album: 'A Night at the Opera',
            year: 1975
          })
        ).toBe('unchanged')
        expect(songRow(id)?.updatedAt).toBe(CREATED.toISOString())
        expect(
          repository.updateHeader(crypto.randomUUID(), {
            title: 'X',
            artist: 'Y',
            album: null,
            year: null
          })
        ).toBe('notFound')
      })
    })
  })
})
