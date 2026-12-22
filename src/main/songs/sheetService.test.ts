import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SHEET_SOURCE_FIELDS, SongSheetSchema, type SongSheet } from '@shared/domain/songSheet'
import type { DatabaseConnection } from '../db/client'
import { createSongSheetRepository, type SongSheetRepository } from '../db/repositories/songSheet'
import { createSongsRepository, type SongsRepository } from '../db/repositories/songs'
import { openTestDatabase } from '../db/testDatabase'
import { AppError } from '../ipc/errors'
import { createMemoryApiCache } from '../sources/cache'
import { SourceError } from '../sources/errors'
import type { GetSongBpmClient, GetSongBpmFacts } from '../sources/getSongBpm'
import type { LrclibClient } from '../sources/lrclib'
import type { Sourced } from '../sources/provenance'
import { createSongSources, createSongSourcesService } from '../sources/service'
import { createFakeFetch } from '../sources/testing'
import type { WikipediaClient, WikipediaContext } from '../sources/wikipedia'
import { createSongSheetService, type SongSheetService } from './sheetService'

const CREATED = new Date('2026-12-07T10:00:00.000Z')
const NOW = new Date('2026-12-09T12:00:00.000Z')
const FETCHED_AT = '2026-12-09T11:59:00.000Z'

/** La IA no se usa aquí (sus tests, en `aiGeneration.test.ts`). */
const NO_AI = {
  ai: { run: () => Promise.reject(new Error('IA no prevista en el test')) },
  getNoteNaming: () => 'solfege' as const
}

/** Promesa que el test resuelve o rechaza cuando quiere (simula una fuente lenta). */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Deja correr las promesas pendientes. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const BPM: Sourced<GetSongBpmFacts> = {
  value: {
    songId: 'o2r0L',
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    key: { tonic: 'Bb', mode: 'major' },
    tempo: { bpm: 72 },
    timeSignature: { beats: 4, beatType: 4 }
  },
  provenance: {
    sourceName: 'GetSongBPM',
    sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L',
    fetchedAt: FETCHED_AT
  }
}

const LYRICS = {
  value: { plain: 'Is this the real life?', synced: null, instrumental: false },
  provenance: {
    sourceName: 'LRCLIB' as const,
    sourceUrl: 'https://lrclib.net/api/get/1',
    fetchedAt: FETCHED_AT
  }
}

const CONTEXT: WikipediaContext = {
  value: {
    text: 'Canción de Queen.',
    articleTitle: 'Bohemian Rhapsody',
    description: null,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
  },
  provenance: {
    sourceName: 'Wikipedia',
    sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody',
    fetchedAt: FETCHED_AT
  },
  locale: 'es'
}

let connection: DatabaseConnection
let songs: SongsRepository
beforeEach(() => {
  connection = openTestDatabase()
  songs = createSongsRepository(connection.db, { now: () => CREATED })
})
afterEach(() => {
  connection.close()
})

interface Clients {
  getSongBpm: GetSongBpmClient
  lrclib: LrclibClient
  wikipedia: WikipediaClient
}

/** Fuentes controladas por el test: cada cliente responde con la promesa que se le pase. */
function controlledClients() {
  const bpm = deferred<Sourced<GetSongBpmFacts>>()
  const lyrics = deferred<typeof LYRICS>()
  const context = deferred<WikipediaContext>()
  const clients = {
    getSongBpm: { findSong: vi.fn(() => bpm.promise) },
    lrclib: { getLyrics: vi.fn(() => lyrics.promise) },
    wikipedia: { getSongContext: vi.fn(() => context.promise) }
  }
  return { bpm, lyrics, context, clients }
}

function setup(
  clients: Clients,
  wrapRepository: (repository: SongSheetRepository) => SongSheetRepository = (r) => r
) {
  const events: SongSheet[] = []
  const service: SongSheetService = createSongSheetService({
    repository: wrapRepository(createSongSheetRepository(connection.db, { now: () => NOW })),
    sources: createSongSourcesService({
      musicBrainz: { searchRecordings: () => Promise.reject(new Error('no se usa')) },
      ...clients,
      getLocale: () => 'es'
    }),
    onSheetChanged: (sheet) => {
      // Cada aviso cumple el contrato del evento.
      expect(SongSheetSchema.safeParse(sheet).success).toBe(true)
      events.push(sheet)
    },
    getLocale: () => 'es',
    ...NO_AI,
    now: () => NOW
  })
  return { service, events }
}

function createCover(): string {
  return songs.createCover({ title: 'Bohemian Rhapsody', artist: 'Queen' }).id
}

describe('createSongSheetService (SONA-35)', () => {
  it('getSheet: NOT_FOUND si la canción no existe', () => {
    const { service } = setup(controlledClients().clients)
    expect(() => service.getSheet(crypto.randomUUID())).toThrow(AppError)
  })

  it('carga progresiva: cada fuente se guarda y se avisa en cuanto llega (H-030 CA2)', async () => {
    const { bpm, lyrics, context, clients } = controlledClients()
    const { service, events } = setup(clients)
    const id = createCover()

    const done = service.fetchSheetFacts(id)
    await flush()
    // Al empezar: consultando, con las tres fuentes pendientes.
    expect(events.at(-1)?.sourceFetch).toEqual({
      status: 'fetching',
      startedAt: NOW.toISOString(),
      pendingSources: ['GetSongBPM', 'LRCLIB', 'Wikipedia'],
      failures: []
    })
    expect(service.getSheet(id).sourceFetch.status).toBe('fetching')

    // Llega la letra antes que las demás.
    lyrics.resolve(LYRICS)
    await flush()
    expect(events.at(-1)?.fields.lyrics).toHaveLength(1)
    expect(events.at(-1)?.fields.key).toEqual([])
    expect(events.at(-1)?.sourceFetch).toMatchObject({
      status: 'fetching',
      pendingSources: ['GetSongBPM', 'Wikipedia']
    })

    // Wikipedia falla: no bloquea a las demás y se ve ya como fallo.
    context.reject(new SourceError('NOT_FOUND', 'Wikipedia', 'Sin página'))
    await flush()
    expect(events.at(-1)?.sourceFetch).toEqual({
      status: 'fetching',
      startedAt: NOW.toISOString(),
      pendingSources: ['GetSongBPM'],
      failures: [{ source: 'Wikipedia', code: 'NOT_FOUND', retryAfterMs: null }]
    })

    bpm.resolve(BPM)
    const sheet = await done
    expect(sheet.fields.key.map((v) => v.value)).toEqual([{ tonic: 'Bb', mode: 'major' }])
    expect(sheet.fields.tempo[0]?.provenance).toEqual({
      kind: 'source',
      sourceName: 'GetSongBPM',
      sourceUrl: BPM.provenance.sourceUrl
    })
    expect(sheet.sourceFetch).toEqual({
      status: 'done',
      completedAt: NOW.toISOString(),
      failures: [{ source: 'Wikipedia', code: 'NOT_FOUND', retryAfterMs: null }]
    })
    expect(events.at(-1)).toEqual(sheet)
    // Inicio + 3 fuentes + final.
    expect(events).toHaveLength(5)
    // Se guarda: una lectura posterior (sin red) ve lo mismo (H-030 CA3).
    expect(service.getSheet(id)).toEqual(sheet)
  })

  it('dos llamadas a la vez para la misma canción hacen una sola consulta', async () => {
    const { bpm, lyrics, context, clients } = controlledClients()
    const { service } = setup(clients)
    const id = createCover()

    const first = service.fetchSheetFacts(id)
    const second = service.fetchSheetFacts(id)
    expect(second).toBe(first)
    bpm.resolve(BPM)
    lyrics.resolve(LYRICS)
    context.resolve(CONTEXT)
    const [a, b] = await Promise.all([first, second])
    expect(a).toEqual(b)
    expect(clients.getSongBpm.findSong).toHaveBeenCalledOnce()
    expect(clients.lrclib.getLyrics).toHaveBeenCalledOnce()
    expect(clients.wikipedia.getSongContext).toHaveBeenCalledOnce()
    expect(a.fields.key).toHaveLength(1)
  })

  it('volver a consultar no duplica los valores idénticos', async () => {
    const clients: Clients = {
      getSongBpm: { findSong: () => Promise.resolve(BPM) },
      lrclib: { getLyrics: () => Promise.resolve(LYRICS) },
      wikipedia: { getSongContext: () => Promise.resolve(CONTEXT) }
    }
    const { service } = setup(clients)
    const id = createCover()
    const first = await service.fetchSheetFacts(id)
    const second = await service.fetchSheetFacts(id)
    expect(second.fields).toEqual(first.fields)
    for (const field of Object.values(SHEET_SOURCE_FIELDS).flat()) {
      expect(second.fields[field]).toHaveLength(1)
    }
  })

  it('GetSongBPM sin clave es un fallo de esa fuente, no de la ficha', async () => {
    const { service } = setup({
      getSongBpm: {
        findSong: () =>
          Promise.reject(new SourceError('NO_API_KEY', 'GetSongBPM', 'No hay clave de la API'))
      },
      lrclib: { getLyrics: () => Promise.resolve(LYRICS) },
      wikipedia: { getSongContext: () => Promise.resolve(CONTEXT) }
    })
    const sheet = await service.fetchSheetFacts(createCover())
    expect(sheet.sourceFetch).toEqual({
      status: 'done',
      completedAt: NOW.toISOString(),
      failures: [{ source: 'GetSongBPM', code: 'NO_API_KEY', retryAfterMs: null }]
    })
    expect(sheet.fields.key).toEqual([])
    expect(sheet.fields.lyrics).toHaveLength(1)
    expect(sheet.fields['context.about']).toHaveLength(1)
  })

  it('una composición no consulta las fuentes', async () => {
    const { clients } = controlledClients()
    const { service, events } = setup(clients)
    const { id } = songs.createOriginal({
      title: 'Nana',
      key: { tonic: 'C', mode: 'major' },
      timeSignature: { beats: 4, beatType: 4 },
      tempo: { bpm: 90 }
    })
    const sheet = await service.fetchSheetFacts(id)
    expect(sheet.sourceFetch).toEqual({ status: 'notApplicable' })
    expect(sheet.fields.key[0]?.provenance).toEqual({ kind: 'user' })
    expect(clients.getSongBpm.findSong).not.toHaveBeenCalled()
    expect(clients.lrclib.getLyrics).not.toHaveBeenCalled()
    expect(clients.wikipedia.getSongContext).not.toHaveBeenCalled()
    expect(events).toEqual([])
  })

  it('fetchSheetFacts de una canción que no existe: NOT_FOUND', async () => {
    const { service } = setup(controlledClients().clients)
    await expect(service.fetchSheetFacts(crypto.randomUUID())).rejects.toMatchObject({
      code: 'NOT_FOUND'
    })
  })

  it('un fallo de la BD sí hace fallar la consulta, y la ficha deja de estar consultando', async () => {
    const { bpm, lyrics, context, clients } = controlledClients()
    // La BD falla al guardar (p. ej. disco lleno).
    const { service, events } = setup(clients, (repository) => ({
      ...repository,
      saveSourceValues: () => {
        throw new Error('SQLITE_FULL')
      }
    }))
    const id = createCover()
    const done = service.fetchSheetFacts(id)
    await flush()
    lyrics.resolve(LYRICS)
    await expect(done).rejects.toThrow('SQLITE_FULL')
    expect(events.at(-1)?.sourceFetch).toEqual({ status: 'never' })
    // Lo que llega después ya no se guarda ni se avisa.
    const count = events.length
    bpm.resolve(BPM)
    context.resolve(CONTEXT)
    await flush()
    expect(events).toHaveLength(count)
    expect(service.getSheet(id).sourceFetch).toEqual({ status: 'never' })
  })

  it('selectFieldValue elige otro valor, avisa y actualiza la librería', async () => {
    const { service, events } = setup({
      getSongBpm: { findSong: () => Promise.resolve(BPM) },
      lrclib: { getLyrics: () => Promise.resolve(LYRICS) },
      wikipedia: { getSongContext: () => Promise.resolve(CONTEXT) }
    })
    const id = createCover()
    await service.fetchSheetFacts(id)
    // Un segundo tempo (de la IA, todavía sin canal) para poder elegir.
    const aiId = crypto.randomUUID()
    connection.sqlite
      .prepare(
        `INSERT INTO song_field_values (id, song_id, field, value, provenance_kind, model, is_selected, fetched_at)
         VALUES (?, ?, 'tempo', '{"bpm":144}', 'ai', 'claude-sonnet-5-5', 0, ?)`
      )
      .run(aiId, id, FETCHED_AT)
    events.length = 0

    const sheet = service.selectFieldValue(id, aiId)
    expect(sheet.fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
      [144, true],
      [72, false]
    ])
    expect(sheet.song.updatedAt).toBe(NOW.toISOString())
    expect(events).toEqual([sheet])
    expect(songs.getSummary(id)?.tempo).toEqual({ bpm: 144 })

    // Elegir el mismo otra vez no avisa.
    service.selectFieldValue(id, aiId)
    expect(events).toHaveLength(1)
    expect(() => service.selectFieldValue(id, crypto.randomUUID())).toThrow(AppError)
  })

  it('sin red: cada fuente falla con NETWORK_ERROR y getSheet sigue funcionando (clientes reales, sin red)', async () => {
    const offline = createFakeFetch([() => Promise.reject(new TypeError('fetch failed'))])
    const sources = createSongSources({
      db: connection.db,
      appVersion: '1.0.0',
      secrets: { getSecret: () => Promise.resolve('clave-de-prueba') },
      getLocale: () => 'es',
      fetch: offline.fetch,
      cache: createMemoryApiCache()
    })
    const service = createSongSheetService({
      repository: createSongSheetRepository(connection.db, { now: () => NOW }),
      sources,
      onSheetChanged: () => undefined,
      getLocale: () => 'es',
      ...NO_AI,
      now: () => NOW
    })
    const id = createCover()
    const sheet = await service.fetchSheetFacts(id)
    expect(sheet.sourceFetch).toEqual({
      status: 'done',
      completedAt: NOW.toISOString(),
      failures: [
        { source: 'GetSongBPM', code: 'NETWORK_ERROR', retryAfterMs: null },
        { source: 'LRCLIB', code: 'NETWORK_ERROR', retryAfterMs: null },
        { source: 'Wikipedia', code: 'NETWORK_ERROR', retryAfterMs: null }
      ]
    })
    expect(service.getSheet(id).song.title).toBe('Bohemian Rhapsody')
  })

  it('sin clave de GetSongBPM, el cliente real no llama a la red', async () => {
    const fake = createFakeFetch([() => Promise.reject(new TypeError('fetch failed'))])
    const service = createSongSheetService({
      repository: createSongSheetRepository(connection.db, { now: () => NOW }),
      sources: createSongSources({
        db: connection.db,
        appVersion: '1.0.0',
        secrets: { getSecret: () => Promise.resolve(undefined) },
        getLocale: () => 'es',
        fetch: fake.fetch,
        cache: createMemoryApiCache()
      }),
      onSheetChanged: () => undefined,
      getLocale: () => 'es',
      ...NO_AI,
      now: () => NOW
    })
    const sheet = await service.fetchSheetFacts(createCover())
    expect(sheet.sourceFetch.status === 'done' && sheet.sourceFetch.failures[0]).toEqual({
      source: 'GetSongBPM',
      code: 'NO_API_KEY',
      retryAfterMs: null
    })
    expect(fake.requests.some((r) => r.url.hostname.includes('getsongbpm'))).toBe(false)
  })
})

describe('corregir la ficha (SONA-36, H-032)', () => {
  const sources = {
    getSongBpm: { findSong: () => Promise.resolve(BPM) },
    lrclib: { getLyrics: () => Promise.resolve(LYRICS) },
    wikipedia: { getSongContext: () => Promise.resolve(CONTEXT) }
  }

  it('editFieldValue guarda el valor de la autora, lo elige, avisa y lo conserva al volver a consultar (CA1-CA2)', async () => {
    const { service, events } = setup(sources)
    const id = createCover()
    await service.fetchSheetFacts(id)
    events.length = 0

    const sheet = service.editFieldValue({ songId: id, field: 'tempo', value: { bpm: 70 } })
    expect(sheet.fields.tempo.map((v) => [v.value.bpm, v.provenance.kind, v.isSelected])).toEqual([
      [70, 'user', true],
      [72, 'source', false]
    ])
    expect(sheet.song.updatedAt).toBe(NOW.toISOString())
    expect(events).toEqual([sheet])
    expect(songs.getSummary(id)?.tempo).toEqual({ bpm: 70 })

    // El mismo valor otra vez: no cambia nada ni avisa.
    service.editFieldValue({ songId: id, field: 'tempo', value: { bpm: 70 } })
    expect(events).toHaveLength(1)

    // Volver a consultar las fuentes no lo sobrescribe.
    const refetched = await service.fetchSheetFacts(id)
    expect(refetched.fields.tempo[0]).toMatchObject({ value: { bpm: 70 }, isSelected: true })
  })

  it('editFieldValue en el contexto guarda el texto con el idioma de la interfaz', () => {
    const { service } = setup(sources)
    const id = createCover()
    const sheet = service.editFieldValue({
      songId: id,
      field: 'context.about',
      value: { text: 'Mi lectura.' }
    })
    expect(sheet.fields['context.about']).toEqual([
      expect.objectContaining({
        value: {
          text: 'Mi lectura.',
          articleTitle: null,
          description: null,
          license: null,
          licenseUrl: null
        },
        provenance: { kind: 'user' },
        locale: 'es',
        isSelected: true
      })
    ])
  })

  it('editFieldValue en una composición sustituye su valor y lo copia a la librería', () => {
    const { service, events } = setup(sources)
    const { id } = songs.createOriginal({
      title: 'Nana',
      key: { tonic: 'Eb', mode: 'major' },
      timeSignature: { beats: 6, beatType: 8 },
      tempo: { bpm: 72 }
    })
    const sheet = service.editFieldValue({
      songId: id,
      field: 'timeSignature',
      value: { beats: 3, beatType: 4 }
    })
    expect(sheet.fields.timeSignature).toHaveLength(1)
    expect(sheet.fields.timeSignature[0]?.value).toEqual({ beats: 3, beatType: 4 })
    expect(songs.getSummary(id)?.timeSignature).toEqual({ beats: 3, beatType: 4 })
    expect(events).toHaveLength(1)
  })

  it('editar mientras se consultan las fuentes devuelve la ficha «consultando»', async () => {
    const { bpm, lyrics, context, clients } = controlledClients()
    const { service } = setup(clients)
    const id = createCover()
    const done = service.fetchSheetFacts(id)
    await flush()
    const sheet = service.editFieldValue({ songId: id, field: 'tempo', value: { bpm: 70 } })
    expect(sheet.sourceFetch.status).toBe('fetching')
    bpm.resolve(BPM)
    lyrics.resolve(LYRICS)
    context.resolve(CONTEXT)
    const final = await done
    expect(final.fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([
      [70, true],
      [72, false]
    ])
  })

  it('removeFieldEdit vuelve al valor de la fuente y avisa; sin edición no avisa', async () => {
    const { service, events } = setup(sources)
    const id = createCover()
    await service.fetchSheetFacts(id)
    service.editFieldValue({ songId: id, field: 'tempo', value: { bpm: 70 } })
    events.length = 0

    const sheet = service.removeFieldEdit(id, 'tempo')
    expect(sheet.fields.tempo.map((v) => [v.value.bpm, v.isSelected])).toEqual([[72, true]])
    expect(events).toEqual([sheet])
    expect(songs.getSummary(id)?.tempo).toEqual({ bpm: 72 })

    service.removeFieldEdit(id, 'tempo')
    expect(events).toHaveLength(1)
  })

  it('setFieldValueVerified marca y desmarca sin cambiar el valor y avisa (CA3)', async () => {
    const { service, events } = setup(sources)
    const id = createCover()
    await service.fetchSheetFacts(id)
    const [tempo] = service.getSheet(id).fields.tempo
    events.length = 0

    const verified = service.setFieldValueVerified(id, tempo?.id ?? '', true)
    expect(verified.fields.tempo[0]).toEqual({ ...tempo, verifiedAt: NOW.toISOString() })
    expect(events).toEqual([verified])
    // Repetirlo no avisa.
    service.setFieldValueVerified(id, tempo?.id ?? '', true)
    expect(events).toHaveLength(1)

    const unverified = service.setFieldValueVerified(id, tempo?.id ?? '', false)
    expect(unverified.fields.tempo[0]?.verifiedAt).toBeNull()
    expect(events).toHaveLength(2)
  })

  it('setFieldValueVerified: un valor de la autora es INVALID_INPUT; uno inexistente, NOT_FOUND', () => {
    const { service, events } = setup(sources)
    const id = createCover()
    const sheet = service.editFieldValue({ songId: id, field: 'tempo', value: { bpm: 70 } })
    events.length = 0
    const mine = sheet.fields.tempo[0]?.id ?? ''

    const errorOf = (fn: () => unknown): AppError | undefined => {
      try {
        fn()
      } catch (error) {
        if (error instanceof AppError) return error
        throw error
      }
      return undefined
    }
    expect(errorOf(() => service.setFieldValueVerified(id, mine, true))?.toIpcError()).toEqual({
      code: 'INVALID_INPUT',
      message: 'Un valor de la autora no se verifica',
      details: { issues: [{ path: 'valueId', code: 'user_value' }] }
    })
    expect(errorOf(() => service.setFieldValueVerified(id, crypto.randomUUID(), true))?.code).toBe(
      'NOT_FOUND'
    )
    expect(events).toEqual([])
  })

  it('updateHeader corrige la cabecera y avisa; el artista debe encajar con el tipo', () => {
    const { service, events } = setup(sources)
    const id = createCover()
    const sheet = service.updateHeader({
      id,
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: 'A Night at the Opera',
      year: 1975
    })
    expect(sheet.song).toMatchObject({ album: 'A Night at the Opera', year: 1975 })
    expect(sheet.song.updatedAt).toBe(NOW.toISOString())
    expect(events).toEqual([sheet])

    expect(() =>
      service.updateHeader({
        id,
        title: 'Bohemian Rhapsody',
        artist: null,
        album: null,
        year: null
      })
    ).toThrow(AppError)
    expect(() =>
      service.updateHeader({
        id: crypto.randomUUID(),
        title: 'X',
        artist: 'Y',
        album: null,
        year: null
      })
    ).toThrow(AppError)
    expect(events).toHaveLength(1)
  })

  it('editFieldValue y removeFieldEdit: NOT_FOUND si la canción no existe', () => {
    const { service, events } = setup(sources)
    const missing = crypto.randomUUID()
    expect(() =>
      service.editFieldValue({ songId: missing, field: 'tempo', value: { bpm: 70 } })
    ).toThrow(AppError)
    expect(() => service.removeFieldEdit(missing, 'tempo')).toThrow(AppError)
    expect(events).toEqual([])
  })
})

describe('letra (SONA-37, H-034)', () => {
  const MINE = 'Mi letra\ncon dos líneas'

  /** LRCLIB no encuentra la letra la primera vez y la encuentra la segunda. */
  function lyricsLaterFound() {
    const getLyrics = vi
      .fn<LrclibClient['getLyrics']>()
      .mockRejectedValueOnce(new SourceError('NOT_FOUND', 'LRCLIB', 'Sin letra'))
      .mockResolvedValue(LYRICS)
    return {
      getSongBpm: { findSong: () => Promise.resolve(BPM) },
      lrclib: { getLyrics },
      wikipedia: { getSongContext: () => Promise.resolve(CONTEXT) }
    }
  }

  it('si LRCLIB no la encuentra, la pego; al volver a consultar y encontrarla, la mía sigue elegida (CA1, H-032 CA2)', async () => {
    const { service, events } = setup(lyricsLaterFound())
    const id = createCover()
    const first = await service.fetchSheetFacts(id)
    expect(first.fields.lyrics).toEqual([])
    expect(first.sourceFetch).toMatchObject({
      failures: [{ source: 'LRCLIB', code: 'NOT_FOUND' }]
    })
    events.length = 0

    const pasted = service.editFieldValue({
      songId: id,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })
    expect(pasted.fields.lyrics).toEqual([
      expect.objectContaining({
        value: { plain: MINE, synced: null, instrumental: false },
        provenance: { kind: 'user' },
        // Sin idioma aunque la interfaz esté en español (ADR 0012 D10).
        locale: null,
        isSelected: true,
        verifiedAt: null,
        obtainedAt: NOW.toISOString()
      })
    ])
    expect(pasted.song.updatedAt).toBe(NOW.toISOString())
    expect(events).toEqual([pasted])

    // La misma letra otra vez: no cambia nada ni avisa.
    service.editFieldValue({
      songId: id,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })
    expect(events).toHaveLength(1)

    // Volver a consultar: LRCLIB da su letra, que queda como alternativa.
    const refetched = await service.fetchSheetFacts(id)
    expect(
      refetched.fields.lyrics.map((v) => [v.value.plain, v.provenance.kind, v.isSelected])
    ).toEqual([
      [MINE, 'user', true],
      ['Is this the real life?', 'source', false]
    ])
    expect(refetched.fields.lyrics[1]?.locale).toBeNull()
    expect(refetched.sourceFetch).toMatchObject({ status: 'done', failures: [] })
  })

  it('puedo marcarla como instrumental y quitar la edición devuelve la de LRCLIB', async () => {
    const { service, events } = setup(lyricsLaterFound())
    const id = createCover()
    await service.fetchSheetFacts(id)
    await service.fetchSheetFacts(id)
    events.length = 0

    const instrumental = service.editFieldValue({
      songId: id,
      field: 'lyrics',
      value: { instrumental: true }
    })
    expect(
      instrumental.fields.lyrics.map((v) => [v.value, v.provenance.kind, v.isSelected])
    ).toEqual([
      [{ plain: null, synced: null, instrumental: true }, 'user', true],
      [LYRICS.value, 'source', false]
    ])

    // Pegar después la letra reescribe el mismo valor (uno solo de la autora).
    const pasted = service.editFieldValue({
      songId: id,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })
    expect(
      pasted.fields.lyrics.filter((v) => v.provenance.kind === 'user').map((v) => [v.id, v.value])
    ).toEqual([
      [instrumental.fields.lyrics[0]?.id, { plain: MINE, synced: null, instrumental: false }]
    ])

    const removed = service.removeFieldEdit(id, 'lyrics')
    expect(removed.fields.lyrics.map((v) => [v.value, v.provenance.kind, v.isSelected])).toEqual([
      [LYRICS.value, 'source', true]
    ])
    expect(events).toHaveLength(3)
  })

  it('verifico la letra de LRCLIB sin cambiarla; mi edición no la toca', async () => {
    const { service } = setup(lyricsLaterFound())
    const id = createCover()
    await service.fetchSheetFacts(id)
    await service.fetchSheetFacts(id)
    const [lrclib] = service.getSheet(id).fields.lyrics

    const verified = service.setFieldValueVerified(id, lrclib?.id ?? '', true)
    expect(verified.fields.lyrics).toEqual([{ ...lrclib, verifiedAt: NOW.toISOString() }])

    const edited = service.editFieldValue({
      songId: id,
      field: 'lyrics',
      value: { instrumental: false, text: MINE }
    })
    expect(
      edited.fields.lyrics.map((v) => [v.provenance.kind, v.isSelected, v.verifiedAt])
    ).toEqual([
      ['user', true, null],
      ['source', false, NOW.toISOString()]
    ])
    // Mi letra no se verifica (ya es lo que manda).
    expect(() =>
      service.setFieldValueVerified(id, edited.fields.lyrics[0]?.id ?? '', true)
    ).toThrow(AppError)
  })
})
