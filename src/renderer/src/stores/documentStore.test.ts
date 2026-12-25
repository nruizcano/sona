import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createEmptyScore } from '@shared/domain/createScore'
import type { ScoreDocument } from '@shared/domain/score'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { createDocumentStore, SAVE_DELAY_MS, type DocumentStore } from './documentStore'

const ID = '7d1e2f3a-4b5c-4d6e-8f70-819a2b3c4d5e'
const DOCUMENT = createEmptyScore({
  key: { tonic: 'C', mode: 'major' },
  time: { beats: 4, beatType: 4 },
  bpm: 90,
  measureCount: 2,
  newId: () => 'id'
})

type Arrangements = Window['sona']['arrangements']
const get = vi.fn<Arrangements['get']>()
const saveDocument = vi.fn<Arrangements['saveDocument']>()
let store: DocumentStore

beforeEach(async () => {
  vi.useFakeTimers()
  get.mockReset().mockResolvedValue(
    ok({
      id: ID,
      name: 'Sencillo',
      song: { id: ID, title: 'Yesterday' },
      revision: 4,
      document: DOCUMENT
    })
  )
  saveDocument
    .mockReset()
    .mockImplementation(({ baseRevision }) => Promise.resolve(ok({ revision: baseRevision + 1 })))
  store = createDocumentStore({
    sona: () => createSonaMock({ arrangements: { get, saveDocument } })
  })
  await store.getState().load(ID)
})
afterEach(() => {
  vi.useRealTimers()
})

const setBpm =
  (bpm: number) =>
  (draft: ScoreDocument): void => {
    draft.measures[0]!.tempo!.bpm = bpm
  }
const bpms = (): (number | undefined)[] =>
  saveDocument.mock.calls.map(([{ document }]) => document.measures[0]?.tempo?.bpm)
const bpm = (): number | undefined => {
  const { view } = store.getState()
  return view.status === 'ready' ? view.document.measures[0]?.tempo?.bpm : undefined
}

it('guarda una vez, un segundo después del último cambio, y encadena las revisiones', async () => {
  const { commit } = store.getState()
  commit(setBpm(91))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
  commit(setBpm(92))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
  expect(saveDocument).not.toHaveBeenCalled()
  expect(store.getState().save.status).toBe('saving')
  await vi.advanceTimersByTimeAsync(1)
  expect(store.getState().save.status).toBe('saved')
  commit(setBpm(93))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(bpms()).toEqual([92, 93])
  expect(saveDocument.mock.calls.map(([input]) => input.baseRevision)).toEqual([4, 5])
  // El original no se toca, y los compases que no cambian son los mismos objetos.
  expect(DOCUMENT.measures[0]?.tempo?.bpm).toBe(90)
  const { view } = store.getState()
  expect(view.status === 'ready' && view.document.measures[1]).toBe(DOCUMENT.measures[1])
})

it('una receta que no cambia nada no se guarda', async () => {
  store.getState().commit(setBpm(90))
  expect(store.getState().save.status).toBe('saved')
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(saveDocument).not.toHaveBeenCalled()
})

it('`flush` guarda ya, y también lo que cambie mientras se escribe', async () => {
  let finish = (): void => {}
  saveDocument.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve(ok({ revision: 5 }))
      })
  )
  const { commit, flush } = store.getState()
  commit(setBpm(91))
  const first = flush()
  commit(setBpm(92))
  const second = flush()
  expect(saveDocument).toHaveBeenCalledTimes(1)
  finish()
  expect(await Promise.all([first, second])).toEqual([true, true])
  expect(bpms()).toEqual([91, 92])
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(saveDocument).toHaveBeenCalledTimes(2)
})

it('si no se puede guardar conserva los cambios y el siguiente intento los guarda', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  saveDocument.mockResolvedValueOnce(err('INTERNAL')).mockRejectedValueOnce(new Error('puente'))
  const { commit, flush } = store.getState()
  commit(setBpm(91))
  expect(await flush()).toBe(false)
  expect(store.getState().save).toMatchObject({ status: 'error', error: { code: 'INTERNAL' } })
  expect(bpm()).toBe(91)
  expect(await flush()).toBe(false)
  expect(store.getState().save).toEqual({ status: 'error', error: null })
  commit(setBpm(92))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(store.getState().save.status).toBe('saved')
  expect(saveDocument.mock.lastCall?.[0].baseRevision).toBe(4)
})

it('abrir de nuevo descarta lo que no se había guardado', async () => {
  store.getState().commit(setBpm(91))
  await store.getState().load(ID)
  expect(bpm()).toBe(90)
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(saveDocument).not.toHaveBeenCalled()
})
