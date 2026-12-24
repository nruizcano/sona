import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseConnection } from '../client'
import { aiUsage } from '../schema'
import { openTestDatabase } from '../testDatabase'
import { createAiUsageRepository, type AiUsageRecord } from './aiUsage'
import { createSongsRepository } from './songs'

let connection: DatabaseConnection
let clock: Date
const repo = () => createAiUsageRepository(connection.db, { now: () => clock })

function record(overrides: Partial<AiUsageRecord> = {}): AiUsageRecord {
  return {
    feature: 'song.chords',
    songId: null,
    model: 'claude-sonnet-5-5',
    inputTokens: 1_000,
    outputTokens: 500,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheReadTokens: 0,
    webSearchRequests: 0,
    costUsd: 0.01,
    pricingVersion: '2026-12-04',
    status: 'ok',
    locale: 'es',
    ...overrides
  }
}

beforeEach(() => {
  connection = openTestDatabase()
  clock = new Date('2026-12-07T10:00:00.000Z')
})
afterEach(() => {
  connection.close()
})

describe('createAiUsageRepository (ADR 0006 D2)', () => {
  it('guarda la fila con su fecha, locale y precio', () => {
    const id = repo().insert(record({ locale: 'en-GB' }))
    const rows = connection.db.select().from(aiUsage).all()
    expect(rows).toEqual([
      expect.objectContaining({
        id,
        createdAt: '2026-12-07T10:00:00.000Z',
        locale: 'en-GB',
        pricingVersion: '2026-12-04',
        costUsd: 0.01
      })
    ])
  })

  it('si la canción ya no existe, guarda la fila sin canción (no se pierde el gasto)', () => {
    const song = createSongsRepository(connection.db).createCover({ title: 'A', artist: 'B' })
    const repository = repo()
    const kept = repository.insert(record({ songId: song.id }))
    const orphan = repository.insert(record({ songId: crypto.randomUUID() }))
    const rows = connection.db
      .select({ id: aiUsage.id, songId: aiUsage.songId })
      .from(aiUsage)
      .all()
    expect(rows).toHaveLength(2)
    expect(rows).toEqual(
      expect.arrayContaining([
        { id: kept, songId: song.id },
        { id: orphan, songId: null }
      ])
    )
  })

  it('suma por rango [desde, hasta) y por feature', () => {
    const repository = repo()
    clock = new Date('2026-11-30T23:59:59.999Z')
    repository.insert(record({ costUsd: 1 }))
    clock = new Date('2026-12-01T00:00:00.000Z')
    repository.insert(record({ costUsd: 0.25 }))
    clock = new Date('2026-12-15T00:00:00.000Z')
    repository.insert(record({ feature: 'song.context', costUsd: 0.5 }))
    clock = new Date('2027-01-01T00:00:00.000Z')
    repository.insert(record({ costUsd: 8 }))

    const from = '2026-12-01T00:00:00.000Z'
    const to = '2027-01-01T00:00:00.000Z'
    expect(repository.sumCostBetween(from, to)).toBeCloseTo(0.75, 12)
    expect(repository.sumCostByFeatureBetween(from, to)).toEqual({
      'song.chords': 0.25,
      'song.context': 0.5
    })
    expect(repository.sumCostSince('2026-12-15T00:00:00.000Z')).toBeCloseTo(8.5, 12)
    expect(repository.sumCostBetween('2030-01-01T00:00:00.000Z', '2030-02-01T00:00:00.000Z')).toBe(
      0
    )
  })

  it('coste por canción: suma todo y cuenta solo las llamadas correctas', () => {
    const songs = createSongsRepository(connection.db)
    const song = songs.createCover({ title: 'A', artist: 'B' })
    const other = songs.createCover({ title: 'C', artist: 'D' })
    const repository = repo()
    repository.insert(record({ songId: song.id, costUsd: 0.1 }))
    repository.insert(record({ songId: song.id, costUsd: 0.05 }))
    repository.insert(record({ songId: song.id, costUsd: 0, status: 'error' }))
    repository.insert(record({ songId: other.id, costUsd: 3 }))
    expect(repository.songCost(song.id)).toEqual({
      totalUsd: expect.closeTo(0.15, 12) as number,
      calls: 2
    })
    expect(repository.songCost(crypto.randomUUID())).toEqual({ totalUsd: 0, calls: 0 })
  })

  it('recentCosts: solo correctas, de la feature (y del idioma), las más recientes primero', () => {
    const repository = repo()
    const costs = [0.1, 0.2, 0.3]
    for (const [index, costUsd] of costs.entries()) {
      clock = new Date(Date.UTC(2026, 11, 1 + index))
      repository.insert(record({ costUsd }))
    }
    repository.insert(record({ costUsd: 9, status: 'error' }))
    repository.insert(record({ costUsd: 7, feature: 'normalize' }))
    clock = new Date(Date.UTC(2026, 11, 20))
    repository.insert(record({ costUsd: 0.4, locale: 'en-GB' }))

    expect(repository.recentCosts('song.chords', { limit: 10 })).toEqual([0.4, 0.3, 0.2, 0.1])
    expect(repository.recentCosts('song.chords', { locale: 'es', limit: 2 })).toEqual([0.3, 0.2])
  })

  it('recentCosts con webSearch: solo las que buscaron en internet (SONA-56)', () => {
    const repository = createAiUsageRepository(connection.db)
    repository.insert(record({ costUsd: 0.01, webSearchRequests: 0 }))
    repository.insert(record({ costUsd: 0.09, webSearchRequests: 2 }))
    expect(repository.recentCosts('song.chords', { webSearch: true, limit: 10 })).toEqual([0.09])
  })
})
