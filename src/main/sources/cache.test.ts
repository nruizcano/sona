import * as z from 'zod'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DatabaseConnection } from '../db/client'
import { apiCache } from '../db/schema'
import { openTestDatabase } from '../db/testDatabase'
import {
  SOURCE_CACHE_TTL_MS,
  buildCacheKey,
  createMemoryApiCache,
  createSqliteApiCache,
  normalizeCacheText,
  readThrough
} from './cache'
import { SourceError } from './errors'
import { createVirtualClock } from './testing'

describe('buildCacheKey', () => {
  it('ordena los parámetros y omite los undefined', () => {
    expect(buildCacheKey('LRCLIB', 'get', { b: 2, a: 'x', c: undefined })).toBe(
      'LRCLIB:get:{"a":"x","b":2}'
    )
    expect(buildCacheKey('LRCLIB', 'get', { a: 'x', b: 2 })).toBe(
      buildCacheKey('LRCLIB', 'get', { b: 2, a: 'x' })
    )
  })

  it('conserva mayúsculas en identificadores', () => {
    expect(buildCacheKey('GetSongBPM', 'song', { id: 'o2r0L' })).not.toBe(
      buildCacheKey('GetSongBPM', 'song', { id: 'o2r0l' })
    )
  })
})

describe('normalizeCacheText', () => {
  it('ignora mayúsculas y espacios de más, pero no las tildes', () => {
    expect(normalizeCacheText('  Bohemian   RHAPSODY ')).toBe('bohemian rhapsody')
    expect(normalizeCacheText('Canción')).not.toBe(normalizeCacheText('Cancion'))
  })
})

describe('createSqliteApiCache (tabla api_cache)', () => {
  let connection: DatabaseConnection
  const clock = createVirtualClock()

  beforeEach(() => {
    connection = openTestDatabase()
  })
  afterEach(() => {
    connection.close()
  })

  it('acierto: devuelve la respuesta y la fecha en que se obtuvo', () => {
    const cache = createSqliteApiCache(connection.db, { now: clock.date })
    const fetchedAt = clock.date()
    cache.set('k', 'LRCLIB', { id: 1 }, fetchedAt, SOURCE_CACHE_TTL_MS)
    expect(cache.get('k')).toEqual({ response: { id: 1 }, fetchedAt: fetchedAt.toISOString() })
    const row = connection.db.select().from(apiCache).get()
    expect(row).toMatchObject({
      key: 'k',
      provider: 'LRCLIB',
      expiresAt: new Date(fetchedAt.getTime() + SOURCE_CACHE_TTL_MS).toISOString()
    })
  })

  it('caducada: a los 30 días deja de devolverse', () => {
    let now = new Date('2026-12-07T10:00:00.000Z')
    const cache = createSqliteApiCache(connection.db, { now: () => now })
    cache.set('k', 'Wikipedia', { a: 1 }, now, SOURCE_CACHE_TTL_MS)
    now = new Date(now.getTime() + SOURCE_CACHE_TTL_MS - 1)
    expect(cache.get('k')).toBeDefined()
    now = new Date(now.getTime() + 1)
    expect(cache.get('k')).toBeUndefined()
    expect(cache.purgeExpired()).toBe(1)
    expect(connection.db.select().from(apiCache).all()).toHaveLength(0)
  })

  it('sustituye la entrada de la misma clave', () => {
    const cache = createSqliteApiCache(connection.db, { now: clock.date })
    cache.set('k', 'MusicBrainz', { v: 1 }, clock.date(), SOURCE_CACHE_TTL_MS)
    cache.set('k', 'MusicBrainz', { v: 2 }, clock.date(), SOURCE_CACHE_TTL_MS)
    expect(cache.get('k')?.response).toEqual({ v: 2 })
    expect(connection.db.select().from(apiCache).all()).toHaveLength(1)
  })

  it('una clave que no existe es un fallo de caché', () => {
    const cache = createSqliteApiCache(connection.db, { now: clock.date })
    expect(cache.get('nada')).toBeUndefined()
  })
})

describe('readThrough', () => {
  const schema = z.object({ value: z.number() })
  const clock = createVirtualClock()

  it('fallo de caché: pide, valida, guarda y devuelve la fecha de ahora', async () => {
    const cache = createMemoryApiCache({ now: clock.date })
    const load = vi.fn(() => Promise.resolve({ value: 1, extra: 'se descarta' }))
    const result = await readThrough({
      cache,
      provider: 'LRCLIB',
      key: 'k',
      schema,
      load,
      now: clock.date
    })
    expect(result).toEqual({ data: { value: 1 }, fetchedAt: clock.date().toISOString() })
    expect(cache.entries.get('k')?.response).toEqual({ value: 1 })
  })

  it('acierto: no pide nada y devuelve la fecha original', async () => {
    const cache = createMemoryApiCache({ now: clock.date })
    cache.set(
      'k',
      'LRCLIB',
      { value: 7 },
      new Date('2026-12-01T00:00:00.000Z'),
      SOURCE_CACHE_TTL_MS
    )
    const load = vi.fn(() => Promise.resolve({ value: 1 }))
    const result = await readThrough({
      cache,
      provider: 'LRCLIB',
      key: 'k',
      schema,
      load,
      now: clock.date
    })
    expect(load).not.toHaveBeenCalled()
    expect(result).toEqual({ data: { value: 7 }, fetchedAt: '2026-12-01T00:00:00.000Z' })
  })

  it('una entrada guardada que ya no cumple el esquema se vuelve a pedir', async () => {
    const cache = createMemoryApiCache({ now: clock.date })
    cache.set('k', 'LRCLIB', { antiguo: true }, clock.date(), SOURCE_CACHE_TTL_MS)
    const load = vi.fn(() => Promise.resolve({ value: 2 }))
    const result = await readThrough({
      cache,
      provider: 'LRCLIB',
      key: 'k',
      schema,
      load,
      now: clock.date
    })
    expect(load).toHaveBeenCalledOnce()
    expect(result.data).toEqual({ value: 2 })
  })

  it('respuesta que no cumple el esquema → INVALID_RESPONSE y no se guarda', async () => {
    const cache = createMemoryApiCache({ now: clock.date })
    const promise = readThrough({
      cache,
      provider: 'LRCLIB',
      key: 'k',
      schema,
      load: () => Promise.resolve({ value: 'no es un número' }),
      now: clock.date
    })
    await expect(promise).rejects.toMatchObject({ code: 'INVALID_RESPONSE', source: 'LRCLIB' })
    expect(cache.entries.size).toBe(0)
  })

  it('lo que `reject` rechaza se lanza y no se guarda', async () => {
    const cache = createMemoryApiCache({ now: clock.date })
    const promise = readThrough({
      cache,
      provider: 'GetSongBPM',
      key: 'k',
      schema,
      load: () => Promise.resolve({ value: 0 }),
      reject: () => new SourceError('NOT_FOUND', 'GetSongBPM', 'Sin resultados'),
      now: clock.date
    })
    await expect(promise).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(cache.entries.size).toBe(0)
  })
})
