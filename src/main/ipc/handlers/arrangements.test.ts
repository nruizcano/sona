import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NEW_ARRANGEMENT_MEASURES } from '@shared/domain/arrangementInput'
import type { IpcChannelResult } from '@shared/ipc/api'
import type { DatabaseConnection } from '../../db/client'
import { createArrangementsRepository } from '../../db/repositories/arrangements'
import { createSongsRepository } from '../../db/repositories/songs'
import { arrangements } from '../../db/schema'
import { openTestDatabase } from '../../db/testDatabase'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createArrangementsHandlers } from './arrangements'

const MISSING_ID = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
const strict = { validateOutput: true } as const

let connection: DatabaseConnection
beforeEach(() => {
  connection = openTestDatabase()
})
afterEach(() => {
  connection.close()
})

const handlers = () =>
  failingHandlers(
    createArrangementsHandlers({ repository: createArrangementsRepository(connection.db) })
  )

const arrangement = (songId: string) => ({
  songId,
  name: '  Arreglo 1 ',
  key: { tonic: 'C', mode: 'major' },
  timeSignature: { beats: 4, beatType: 4 },
  tempo: { bpm: 90 }
})

function createdDocument(result: IpcChannelResult<'arrangements:get'>) {
  if (!result.ok) throw new Error(result.error.message)
  return result.value
}

describe('createArrangementsHandlers (SONA-27)', () => {
  it('abre y guarda un arreglo con su partitura y no abre la que no entiende (SONA-60)', async () => {
    const { id: songId } = createSongsRepository(connection.db).createCover({
      title: 'Song',
      artist: 'Band'
    })
    const created = await dispatch('arrangements:create', [arrangement(songId)], handlers(), strict)
    if (!created.ok) throw new Error(created.error.message)
    const { id } = created.value
    const get = (arrangementId = id) =>
      dispatch('arrangements:get', [{ id: arrangementId }], handlers(), strict)
    const store = (document: unknown) =>
      connection.db.update(arrangements).set({ document }).where(eq(arrangements.id, id)).run()

    expect(await get()).toMatchObject({
      ok: true,
      value: {
        id,
        name: 'Arreglo 1',
        song: { id: songId, title: 'Song' },
        revision: 0,
        document: { measures: { length: NEW_ARRANGEMENT_MEASURES }, drafts: [] }
      }
    })
    const { document } = createdDocument(await get())
    const save = (baseRevision: number, arrangementId = id) =>
      dispatch(
        'arrangements:saveDocument',
        [{ id: arrangementId, document, baseRevision }],
        handlers(),
        strict
      )
    expect(await save(0)).toEqual({ ok: true, value: { revision: 1 } })
    expect(await save(0)).toMatchObject({
      ok: false,
      error: { code: 'CONFLICT', details: { currentRevision: 1 } }
    })
    expect(await save(0, MISSING_ID)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    expect(await get(MISSING_ID)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    store({ schemaVersion: 99 })
    expect(await get()).toMatchObject({ ok: false, error: { code: 'SCORE_NEWER_VERSION' } })
    store({ schemaVersion: 1, measures: [] })
    expect(await get()).toMatchObject({ ok: false, error: { code: 'SCORE_UNREADABLE' } })
  })

  it('crea, renombra, duplica y borra; la librería lo refleja', async () => {
    const songs = createSongsRepository(connection.db)
    const { id: songId } = songs.createCover({ title: 'Song', artist: 'Band' })
    const names = () => songs.listLibrary().songs[0]?.arrangements.map(({ name }) => name)

    const created = await dispatch('arrangements:create', [arrangement(songId)], handlers(), strict)
    if (!created.ok) throw new Error(created.error.message)
    // El nombre llega recortado.
    expect(names()).toEqual(['Arreglo 1'])

    const { id } = created.value
    const rename = [{ id, name: 'Fácil' }]
    expect(await dispatch('arrangements:rename', rename, handlers(), strict)).toMatchObject({
      ok: true,
      value: { id, name: 'Fácil' }
    })
    const duplicate = [{ id, name: 'Fácil (copia)' }]
    expect(await dispatch('arrangements:duplicate', duplicate, handlers(), strict)).toMatchObject({
      ok: true,
      value: { name: 'Fácil (copia)' }
    })
    expect(names()?.sort()).toEqual(['Fácil', 'Fácil (copia)'])
    expect(await dispatch('arrangements:delete', [{ id }], handlers(), strict)).toEqual({
      ok: true,
      value: null
    })
    expect(names()).toEqual(['Fácil (copia)'])
  })

  it('NOT_FOUND si la canción o el arreglo no existen', async () => {
    const notFound = { ok: false, error: { code: 'NOT_FOUND' } }
    const named = [{ id: MISSING_ID, name: 'Fácil' }]
    expect(
      await dispatch('arrangements:create', [arrangement(MISSING_ID)], handlers(), strict)
    ).toMatchObject(notFound)
    expect(await dispatch('arrangements:rename', named, handlers(), strict)).toMatchObject(notFound)
    expect(await dispatch('arrangements:duplicate', named, handlers(), strict)).toMatchObject(
      notFound
    )
    expect(
      await dispatch('arrangements:delete', [{ id: MISSING_ID }], handlers(), strict)
    ).toMatchObject(notFound)
  })
})
