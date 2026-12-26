import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyScore } from '@shared/domain/createScore'
import type { ScoreDocument } from '@shared/domain/score'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  createDocumentStore,
  HISTORY_LIMIT,
  SAVE_DELAY_MS,
  type DocumentStore
} from './documentStore'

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
const document = (): ScoreDocument | undefined => {
  const { view } = store.getState()
  return view.status === 'ready' ? view.document : undefined
}
const bpm = (): number | undefined => document()?.measures[0]?.tempo?.bpm

it('guarda una vez, un segundo después del último cambio, y encadena las revisiones', async () => {
  const { commit } = store.getState()
  commit('tempo', setBpm(91))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
  commit('tempo', setBpm(92))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
  expect(saveDocument).not.toHaveBeenCalled()
  expect(store.getState().save.status).toBe('saving')
  await vi.advanceTimersByTimeAsync(1)
  expect(store.getState().save.status).toBe('saved')
  commit('tempo', setBpm(93))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(bpms()).toEqual([92, 93])
  expect(saveDocument.mock.calls.map(([input]) => input.baseRevision)).toEqual([4, 5])
  // El original no se toca, y los compases que no cambian son los mismos objetos.
  expect(DOCUMENT.measures[0]?.tempo?.bpm).toBe(90)
  const { view } = store.getState()
  expect(view.status === 'ready' && view.document.measures[1]).toBe(DOCUMENT.measures[1])
})

it('una receta que no cambia nada no se guarda', async () => {
  store.getState().commit('tempo', setBpm(90))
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
  commit('tempo', setBpm(91))
  const first = flush()
  commit('tempo', setBpm(92))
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
  commit('tempo', setBpm(91))
  expect(await flush()).toBe(false)
  expect(store.getState().save).toMatchObject({ status: 'error', error: { code: 'INTERNAL' } })
  expect(bpm()).toBe(91)
  expect(await flush()).toBe(false)
  expect(store.getState().save).toEqual({ status: 'error', error: null })
  commit('tempo', setBpm(92))
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(store.getState().save.status).toBe('saved')
  expect(saveDocument.mock.lastCall?.[0].baseRevision).toBe(4)
})

describe('deshacer y rehacer (SONA-62)', () => {
  const steps = (): [number, number] => [
    store.getState().past.length,
    store.getState().future.length
  ]

  it('vuelve atrás y adelante paso a paso, y también se guarda', async () => {
    const { commit, undo, redo, flush } = store.getState()
    expect([undo(), redo()]).toEqual([null, null])
    commit('tempo', setBpm(91))
    commit('tempo', setBpm(92))
    commit('tempo', setBpm(92)) // No cambia nada: no es un paso.
    await flush()
    expect(undo()).toBe('tempo')
    expect(bpm()).toBe(91)
    expect(store.getState().save.status).toBe('saving')
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    expect(bpms()).toEqual([92, 91])
    undo()
    expect(bpm()).toBe(90)
    expect(steps()).toEqual([0, 2])
    expect(undo()).toBeNull()
    expect(redo()).toBe('tempo')
    expect(bpm()).toBe(91)
    redo()
    expect(bpm()).toBe(92)
    expect(steps()).toEqual([2, 0])
  })

  it('un cambio nuevo vacía lo que se podía rehacer', () => {
    const { commit, undo, redo } = store.getState()
    commit('tempo', setBpm(91))
    undo()
    commit('tempo', setBpm(95))
    expect(redo()).toBeNull()
    expect(bpm()).toBe(95)
  })

  it('una transacción es un solo paso, aunque quite y añada compases', () => {
    const { commit, beginTransaction, endTransaction, undo, redo } = store.getState()
    beginTransaction('tempo')
    commit('tempo', setBpm(91))
    commit('tempo', ({ measures }) => {
      measures.pop()
    })
    commit('tempo', setBpm(92))
    commit('tempo', ({ measures }) => {
      measures.push({ ...DOCUMENT.measures[1]!, id: 'otro' })
    })
    endTransaction()
    const edited = document()
    expect(steps()).toEqual([1, 0])
    undo()
    expect(document()).toEqual(DOCUMENT)
    redo()
    expect(document()).toEqual(edited)
    // Sin cambios no hay paso.
    beginTransaction('tempo')
    endTransaction()
    expect(steps()).toEqual([1, 0])
  })

  it('deshacer con una transacción abierta la cierra y la deshace entera', () => {
    const { commit, beginTransaction, undo } = store.getState()
    beginTransaction('tempo')
    commit('tempo', setBpm(91))
    commit('tempo', setBpm(92))
    undo()
    expect(bpm()).toBe(90)
    commit('tempo', setBpm(93))
    expect(steps()).toEqual([1, 0])
  })

  it('recuerda los últimos 200 pasos', () => {
    const { commit, undo } = store.getState()
    for (let step = 1; step <= HISTORY_LIMIT + 5; step++) commit('tempo', setBpm(90 + step))
    while (undo());
    expect(bpm()).toBe(95)
  })

  it('el historial se borra al abrir de nuevo el arreglo', async () => {
    store.getState().commit('tempo', setBpm(91))
    store.getState().commit('tempo', setBpm(92))
    store.getState().undo()
    await store.getState().load(ID)
    expect(steps()).toEqual([0, 0])
  })
})

it('abrir de nuevo descarta lo que no se había guardado', async () => {
  store.getState().commit('tempo', setBpm(91))
  await store.getState().load(ID)
  expect(bpm()).toBe(90)
  await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
  expect(saveDocument).not.toHaveBeenCalled()
})
