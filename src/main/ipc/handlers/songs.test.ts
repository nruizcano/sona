import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseConnection } from '../../db/client'
import { createSongsRepository } from '../../db/repositories/songs'
import { arrangements, songs } from '../../db/schema'
import { openTestDatabase } from '../../db/testDatabase'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createSongsHandlers } from './songs'

const NOW = new Date('2026-12-07T10:00:00.000Z')
const MISSING_ID = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
const strict = { validateOutput: true } as const

let connection: DatabaseConnection
beforeEach(() => {
  connection = openTestDatabase()
})
afterEach(() => {
  connection.close()
})

function handlers() {
  const repository = createSongsRepository(connection.db, { now: () => NOW })
  return failingHandlers(createSongsHandlers({ repository }))
}

describe('handlers de songs (SONA-24 y SONA-25)', () => {
  it('songs:createCover recorta los textos, guarda y devuelve la ficha mínima', async () => {
    const result = await dispatch(
      'songs:createCover',
      [{ title: '  Clair de lune ', artist: ' Claude Debussy' }],
      handlers(),
      strict
    )
    expect(result).toMatchObject({
      ok: true,
      value: { kind: 'cover', title: 'Clair de lune', artist: 'Claude Debussy', key: null }
    })
    expect(connection.db.select().from(songs).get()).toMatchObject({
      title: 'Clair de lune',
      titleNorm: 'clair de lune'
    })
  })

  it('songs:createOriginal guarda la composición y songs:get la devuelve', async () => {
    const all = handlers()
    const created = await dispatch(
      'songs:createOriginal',
      [
        {
          title: 'Vals',
          key: { tonic: 'F#', mode: 'minor' },
          timeSignature: { beats: 3, beatType: 4 },
          tempo: { bpm: 90 }
        }
      ],
      all,
      strict
    )
    if (!created.ok) throw new Error('songs:createOriginal ha fallado')
    expect(created.value).toMatchObject({
      kind: 'original',
      artist: null,
      key: { tonic: 'F#', mode: 'minor' },
      timeSignature: { beats: 3, beatType: 4 },
      tempo: { bpm: 90 }
    })
    const read = await dispatch('songs:get', [{ id: created.value.id }], all, strict)
    expect(read).toEqual({ ok: true, value: created.value })
  })

  it('songs:get devuelve NOT_FOUND si la canción no existe', async () => {
    const result = await dispatch('songs:get', [{ id: MISSING_ID }], handlers(), strict)
    expect(result).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Canción no encontrada' }
    })
  })

  it.each([
    ['songs:createCover', { title: 'Mi canción secreta', artist: '   ' }],
    ['songs:createCover', { title: 'Mi canción secreta', artist: 'Band', mbid: 'x' }],
    [
      'songs:createOriginal',
      {
        title: 'Mi canción secreta',
        key: { tonic: 'G#', mode: 'major' },
        timeSignature: { beats: 4, beatType: 4 },
        tempo: { bpm: 90 }
      }
    ],
    [
      'songs:createOriginal',
      {
        title: 'Mi canción secreta',
        key: { tonic: 'C', mode: 'major' },
        timeSignature: { beats: 4, beatType: 4 },
        tempo: { bpm: 1000 }
      }
    ]
  ] as const)('%s rechaza %j sin guardar nada ni devolver los datos', async (channel, input) => {
    const result = await dispatch(channel, [input], handlers(), strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify(result)).not.toContain('secreta')
    expect(connection.db.select().from(songs).all()).toEqual([])
  })

  it('songs:get rechaza un id que no es un UUID', async () => {
    const result = await dispatch('songs:get', [{ id: '1; drop table songs' }], handlers(), strict)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT', details: { issues: [{ path: 'id' }] } }
    })
    expect(JSON.stringify(result)).not.toContain('drop')
  })

  it('songs:list devuelve la librería vacía y luego las canciones con sus arreglos', async () => {
    const all = handlers()
    expect(await dispatch('songs:list', [], all, strict)).toEqual({
      ok: true,
      value: { songs: [] }
    })
    const created = await dispatch(
      'songs:createCover',
      [{ title: 'Clair de lune', artist: 'Claude Debussy' }],
      all,
      strict
    )
    if (!created.ok) throw new Error('songs:createCover ha fallado')
    const arrangementId = '20000000-0000-4000-8000-000000000001'
    connection.db
      .insert(arrangements)
      .values({
        id: arrangementId,
        songId: created.value.id,
        name: 'Sencillo',
        origin: 'imported',
        document: { schemaVersion: 1, measures: [] },
        schemaVersion: 1,
        updatedAt: '2026-12-08T00:00:00.000Z'
      })
      .run()
    expect(await dispatch('songs:list', [], all, strict)).toEqual({
      ok: true,
      value: {
        songs: [
          {
            id: created.value.id,
            kind: 'cover',
            title: 'Clair de lune',
            artist: 'Claude Debussy',
            key: null,
            arrangementCount: 1,
            lastEditedAt: '2026-12-08T00:00:00.000Z',
            arrangements: [
              {
                id: arrangementId,
                name: 'Sencillo',
                origin: 'imported',
                key: null,
                updatedAt: '2026-12-08T00:00:00.000Z'
              }
            ]
          }
        ]
      }
    })
  })

  it('songs:list rechaza cualquier argumento', async () => {
    const result = await dispatch('songs:list', [{ filter: 'secreto' }], handlers(), strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify(result)).not.toContain('secreto')
  })
})
