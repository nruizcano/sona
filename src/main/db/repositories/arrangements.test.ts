import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  NEW_ARRANGEMENT_MEASURES,
  type CreateArrangementInput
} from '@shared/domain/arrangementInput'
import { createEmptyScore } from '@shared/domain/createScore'
import { parseScoreDocument } from '@shared/domain/scoreSchema'
import type { DatabaseConnection } from '../client'
import { arrangements, midiTakes, songs } from '../schema'
import { openTestDatabase } from '../testDatabase'
import { createArrangementsRepository, type ArrangementsRepository } from './arrangements'
import { createSongsRepository } from './songs'

const MISSING_ID = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
const CREATED = '2026-12-07T10:00:00.000Z'
const LATER = '2026-12-08T10:00:00.000Z'

let connection: DatabaseConnection
let repository: ArrangementsRepository
let songId: string
let time: string
beforeEach(() => {
  connection = openTestDatabase()
  time = CREATED
  repository = createArrangementsRepository(connection.db, { now: () => new Date(time) })
  songId = createSongsRepository(connection.db).createCover({ title: 'Song', artist: 'Band' }).id
})
afterEach(() => {
  connection.close()
})

const input = (overrides: Partial<CreateArrangementInput> = {}): CreateArrangementInput => ({
  songId,
  name: 'Arreglo 1',
  key: { tonic: 'Eb', mode: 'major' },
  timeSignature: { beats: 6, beatType: 8 },
  tempo: { bpm: 72.5 },
  ...overrides
})

const rowOf = (id: string) =>
  connection.db.select().from(arrangements).where(eq(arrangements.id, id)).get()

function create(overrides?: Partial<CreateArrangementInput>) {
  const created = repository.create(input(overrides))
  if (!created) throw new Error('no se ha creado')
  return created
}

describe('createArrangementsRepository (SONA-27)', () => {
  it('guarda la partitura y lo que copia la librería; nada si la revisión no coincide', () => {
    const { id } = create()
    connection.db.update(arrangements).set({ origin: 'imported' }).run()
    const document = createEmptyScore({
      key: { tonic: 'A', mode: 'minor' },
      time: { beats: 3, beatType: 4 },
      bpm: 100,
      measureCount: 2,
      newId: () => crypto.randomUUID()
    })
    time = LATER
    expect(repository.saveDocument({ id, document, baseRevision: 0 })).toEqual({
      saved: true,
      revision: 1
    })
    const saved = rowOf(id)
    expect(saved).toMatchObject({
      document,
      revision: 1,
      origin: 'created',
      keyTonic: 'A',
      keyMode: 'minor',
      tempoBpm: 100,
      timeBeats: 3,
      timeBeatType: 4,
      pendingDrafts: 0,
      createdAt: CREATED,
      updatedAt: LATER
    })

    const other = { ...document, measures: document.measures.slice(0, 1) }
    expect(repository.saveDocument({ id, document: other, baseRevision: 0 })).toEqual({
      saved: false,
      revision: 1
    })
    expect(rowOf(id)).toEqual(saved)
    expect(repository.saveDocument({ id: MISSING_ID, document, baseRevision: 0 })).toBeUndefined()
  })

  it('crea un arreglo con una partitura vacía y sus propios datos', () => {
    const created = create()
    expect(created).toEqual({
      id: created.id,
      name: 'Arreglo 1',
      origin: 'created',
      key: { tonic: 'Eb', mode: 'major' },
      updatedAt: CREATED
    })
    const row = rowOf(created.id)
    expect(row).toMatchObject({
      songId,
      revision: 0,
      pendingDrafts: 0,
      tempoBpm: 72.5,
      timeBeats: 6,
      timeBeatType: 8
    })
    const parsed = parseScoreDocument(row?.document)
    if (!parsed.ok) throw new Error('documento no válido')
    expect(parsed.document.measures).toHaveLength(NEW_ARRANGEMENT_MEASURES)
    expect(parsed.document.measures[0]).toMatchObject({
      key: { tonic: 'Eb', mode: 'major' },
      time: { beats: 6, beatType: 8 },
      tempo: { bpm: 72.5, beatUnit: { base: 4, dots: 1 } }
    })
    expect(row?.schemaVersion).toBe(parsed.document.schemaVersion)
  })

  it('cada arreglo tiene su tonalidad y la ficha no cambia; sin canción no crea nada', () => {
    const song = () => connection.db.select().from(songs).get()
    const before = song()
    create()
    create({ name: 'Arreglo 2', key: { tonic: 'A', mode: 'minor' } })
    expect(connection.db.select().from(arrangements).all()).toMatchObject([
      { keyTonic: 'Eb', keyMode: 'major' },
      { keyTonic: 'A', keyMode: 'minor' }
    ])
    expect(song()).toEqual(before)
    expect(repository.create(input({ songId: MISSING_ID }))).toBeUndefined()
  })

  it('renombra sin tocar la partitura', () => {
    const { id } = create()
    const { document, revision } = rowOf(id) ?? {}
    time = LATER
    expect(repository.rename({ id, name: 'Fácil' })).toMatchObject({
      id,
      name: 'Fácil',
      updatedAt: LATER
    })
    expect(rowOf(id)).toMatchObject({ document, revision, createdAt: CREATED })
    expect(repository.rename({ id: MISSING_ID, name: 'Fácil' })).toBeUndefined()
  })

  it('duplica la partitura con sus borradores y sus tomas, sin compartir nada', () => {
    const { id } = create()
    const take = connection.db
      .insert(midiTakes)
      .values({ arrangementId: id, number: 3, mode: 'free', events: [[0, 144, 60, 80]] })
      .returning()
      .get()
    const document = {
      measures: [{ notes: [{ source: { takeId: take.id, index: 0 } }] }],
      drafts: [{ takeId: take.id }]
    }
    connection.db
      .update(arrangements)
      .set({ document, revision: 7, pendingDrafts: 1, origin: 'imported', importedFormat: 'midi' })
      .where(eq(arrangements.id, id))
      .run()
    const before = rowOf(id)
    time = LATER

    const copy = repository.duplicate({ id, name: 'Arreglo 1 (copia)' })
    if (!copy) throw new Error('no se ha duplicado')
    expect(copy.id).not.toBe(id)
    const copiedTake = connection.db
      .select()
      .from(midiTakes)
      .where(eq(midiTakes.arrangementId, copy.id))
      .get()
    expect(copiedTake).toEqual({ ...take, id: copiedTake?.id, arrangementId: copy.id })
    expect(copiedTake?.id).not.toBe(take.id)
    expect(rowOf(copy.id)).toEqual({
      ...before,
      id: copy.id,
      name: 'Arreglo 1 (copia)',
      revision: 0,
      createdAt: LATER,
      updatedAt: LATER,
      document: {
        measures: [{ notes: [{ source: { takeId: copiedTake?.id, index: 0 } }] }],
        drafts: [{ takeId: copiedTake?.id }]
      }
    })
    // El original no cambia, y borrarlo no se lleva las tomas de la copia.
    expect(rowOf(id)).toEqual(before)
    expect(repository.delete(id)).toBe(true)
    expect(connection.db.select().from(midiTakes).all()).toEqual([copiedTake])
    expect(repository.duplicate({ id: MISSING_ID, name: 'Copia' })).toBeUndefined()
  })

  it('borra solo ese arreglo; la canción se queda', () => {
    const first = create()
    const second = create({ name: 'Arreglo 2' })
    expect(repository.delete(first.id)).toBe(true)
    expect(connection.db.select().from(arrangements).all()).toMatchObject([{ id: second.id }])
    expect(connection.db.select().from(songs).all()).toHaveLength(1)
    expect(repository.delete(first.id)).toBe(false)
  })
})
