import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq, getTableName, is, sql } from 'drizzle-orm'
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core'
import { afterEach, describe, expect, it } from 'vitest'
import { AI_FEATURES } from '@shared/ai/spend'
import { ARRANGEMENT_ORIGINS } from '@shared/domain/arrangement'
import { SONG_KINDS } from '@shared/domain/song'
import { EXTERNAL_SOURCE_NAMES, PROVENANCE_KINDS, SONG_FIELDS } from '@shared/domain/songSheet'
import { TAKE_MODES } from '@shared/domain/take'
import { SUPPORTED_LOCALES } from '@shared/i18n/locales'
import type { DatabaseConnection } from './client'
import * as schema from './schema'
import { openMigratedDatabase, openTestDatabase, REAL_MIGRATION_COUNT } from './testDatabase'

/** Todas las tablas exportadas por el esquema. */
const tables: SQLiteTable[] = Object.values(schema as Record<string, unknown>).flatMap((value) =>
  is(value, SQLiteTable) ? [value] : []
)

let connection: DatabaseConnection | undefined
afterEach(() => {
  connection?.close()
  connection = undefined
})

function open(): DatabaseConnection {
  connection = openTestDatabase()
  return connection
}

/** Mensaje de SQLite (Drizzle envuelve el error de `db.run` y lo deja en `cause`). */
function sqliteErrorOf(run: () => unknown): string {
  try {
    run()
  } catch (error) {
    const cause = (error as Error).cause
    return cause instanceof Error ? cause.message : (error as Error).message
  }
  return ''
}

function insertSong(c: DatabaseConnection, id = 's1'): void {
  c.db.insert(schema.songs).values({ id, kind: 'cover', title: 'Song', titleNorm: 'song' }).run()
}

describe('migraciones', () => {
  it('crean exactamente las tablas y columnas del esquema (no falta un db:generate)', () => {
    const { db } = open()
    const dbTables = db
      .all<{ name: string }>(
        sql`select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name <> '__drizzle_migrations'`
      )
      .map((row) => row.name)
      .sort()
    expect(dbTables).toEqual(tables.map((table) => getTableName(table)).sort())

    for (const table of tables) {
      const config = getTableConfig(table)
      const columns = db.all<{ name: string; notnull: number }>(
        sql`select name, "notnull" from pragma_table_info(${config.name})`
      )
      expect(
        columns.map((c) => [c.name, c.notnull === 1]).sort(),
        `columnas de ${config.name}`
      ).toEqual(config.columns.map((c) => [c.name, c.notNull]).sort())
    }
  })

  it('al reabrir no se vuelven a aplicar; en fichero usa WAL y foreign_keys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sona-db-'))
    try {
      const filePath = join(dir, 'sona.db')
      const first = openMigratedDatabase(filePath)
      first.db.insert(schema.settings).values({ key: 'k', value: 'v' }).run()
      first.close()
      first.close() // se puede cerrar dos veces

      connection = openMigratedDatabase(filePath)
      const { db } = connection
      expect(db.all(sql`select hash from __drizzle_migrations`)).toHaveLength(REAL_MIGRATION_COUNT)
      expect(db.get<{ journal_mode: string }>(sql`pragma journal_mode`)?.journal_mode).toBe('wal')
      expect(db.get<{ foreign_keys: number }>(sql`pragma foreign_keys`)?.foreign_keys).toBe(1)
      expect(db.select().from(schema.settings).all()).toHaveLength(1)
    } finally {
      connection?.close()
      connection = undefined
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('si la carpeta de migraciones no existe, lanza', () => {
    expect(() => openMigratedDatabase(':memory:', join(tmpdir(), 'no-existe-sona'))).toThrow()
  })
})

describe('esquema', () => {
  it('DB_LOCALES coincide con los idiomas de la app (ADR 0012 D9)', () => {
    expect([...schema.DB_LOCALES]).toEqual([...SUPPORTED_LOCALES])
  })

  it('AI_FEATURES coincide con el del contrato del gasto de IA (SONA-31)', () => {
    expect([...schema.AI_FEATURES]).toEqual([...AI_FEATURES])
  })

  it('SONG_KINDS coincide con el del dominio compartido', () => {
    expect([...schema.SONG_KINDS]).toEqual([...SONG_KINDS])
  })

  it('SONG_FIELDS, PROVENANCE_KINDS y SOURCE_NAMES coinciden con los de la ficha (SONA-35)', () => {
    expect([...schema.SONG_FIELDS]).toEqual([...SONG_FIELDS])
    expect([...schema.PROVENANCE_KINDS]).toEqual([...PROVENANCE_KINDS])
    expect([...schema.SOURCE_NAMES]).toEqual([...EXTERNAL_SOURCE_NAMES, 'Claude'])
  })

  it('TAKE_MODES coincide con el del dominio compartido', () => {
    expect([...schema.TAKE_MODES]).toEqual([...TAKE_MODES])
  })

  it('ARRANGEMENT_ORIGINS coincide con el del dominio compartido', () => {
    expect([...schema.ARRANGEMENT_ORIGINS]).toEqual([...ARRANGEMENT_ORIGINS])
  })

  it('rellena id y fechas por defecto y guarda JSON', () => {
    const c = open()
    insertSong(c)
    const song = c.db.select().from(schema.songs).get()
    expect(song?.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/)
    const arrangement = c.db
      .insert(schema.arrangements)
      .values({
        songId: 's1',
        name: 'A',
        origin: 'created',
        document: { schemaVersion: 1, measures: [] },
        schemaVersion: 1
      })
      .returning()
      .get()
    expect(arrangement.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(arrangement.document).toEqual({ schemaVersion: 1, measures: [] })
    expect(arrangement.revision).toBe(0)
  })

  it('borrar una canción borra en cascada arreglos, tomas y valores de la ficha, y deja el uso de IA', () => {
    const c = open()
    insertSong(c)
    const usage = c.db
      .insert(schema.aiUsage)
      .values({
        feature: 'song.context',
        songId: 's1',
        model: 'm',
        costUsd: 0.1,
        pricingVersion: '2026-12-04',
        status: 'ok',
        locale: 'es'
      })
      .returning()
      .get()
    c.db
      .insert(schema.songFieldValues)
      .values({
        songId: 's1',
        field: 'context.about',
        value: 'texto',
        provenanceKind: 'ai',
        sourceName: 'Claude',
        aiUsageId: usage.id,
        locale: 'es'
      })
      .run()
    c.db
      .insert(schema.arrangements)
      .values({
        id: 'a1',
        songId: 's1',
        name: 'A',
        origin: 'created',
        document: {},
        schemaVersion: 1
      })
      .run()
    c.db
      .insert(schema.midiTakes)
      .values({ arrangementId: 'a1', number: 1, mode: 'free', events: [[0, 144, 60, 90]] })
      .run()

    c.db.delete(schema.songs).where(eq(schema.songs.id, 's1')).run()

    expect(c.db.select().from(schema.arrangements).all()).toHaveLength(0)
    expect(c.db.select().from(schema.midiTakes).all()).toHaveLength(0)
    expect(c.db.select().from(schema.songFieldValues).all()).toHaveLength(0)
    const kept = c.db.select().from(schema.aiUsage).all()
    expect(kept).toHaveLength(1)
    expect(kept[0]?.songId).toBeNull()
  })

  it('las claves foráneas se comprueban', () => {
    const c = open()
    expect(() =>
      c.db
        .insert(schema.arrangements)
        .values({
          songId: 'no-existe',
          name: 'A',
          origin: 'created',
          document: {},
          schemaVersion: 1
        })
        .run()
    ).toThrow(/FOREIGN KEY/)
  })

  it('como mucho un valor elegido por canción y campo', () => {
    const c = open()
    insertSong(c)
    const value = {
      songId: 's1',
      field: 'key' as const,
      value: { tonic: 'C', mode: 'major' },
      provenanceKind: 'source' as const
    }
    c.db
      .insert(schema.songFieldValues)
      .values({ ...value, isSelected: true })
      .run()
    c.db
      .insert(schema.songFieldValues)
      .values({ ...value, isSelected: false })
      .run()
    c.db
      .insert(schema.songFieldValues)
      .values({ ...value, field: 'tempo', isSelected: true })
      .run()
    expect(() =>
      c.db
        .insert(schema.songFieldValues)
        .values({ ...value, isSelected: true })
        .run()
    ).toThrow(/UNIQUE/)
  })

  it('el número de toma no se repite en un arreglo', () => {
    const c = open()
    insertSong(c)
    c.db
      .insert(schema.arrangements)
      .values({
        id: 'a1',
        songId: 's1',
        name: 'A',
        origin: 'created',
        document: {},
        schemaVersion: 1
      })
      .run()
    c.db
      .insert(schema.midiTakes)
      .values({ arrangementId: 'a1', number: 1, mode: 'free', events: [] })
      .run()
    expect(() =>
      c.db
        .insert(schema.midiTakes)
        .values({ arrangementId: 'a1', number: 1, mode: 'free', events: [] })
        .run()
    ).toThrow(/UNIQUE/)
  })

  it.each([
    [
      'songs.kind',
      sql`insert into songs (id, kind, title, title_norm, created_at, updated_at) values ('x', 'otro', 't', 't', 'n', 'n')`
    ],
    [
      'song_field_values.locale',
      sql`insert into song_field_values (id, song_id, field, value, provenance_kind, fetched_at, locale) values ('v', 's1', 'key', '1', 'user', 'n', 'en-US')`
    ],
    [
      'song_field_values.confidence',
      sql`insert into song_field_values (id, song_id, field, value, provenance_kind, fetched_at, confidence) values ('v', 's1', 'key', '1', 'user', 'n', 1.5)`
    ],
    [
      'song_field_values.provenance_kind',
      sql`insert into song_field_values (id, song_id, field, value, provenance_kind, fetched_at) values ('v', 's1', 'key', '1', 'web', 'n')`
    ],
    [
      'ai_usage.locale',
      sql`insert into ai_usage (id, created_at, feature, model, cost_usd, pricing_version, status, locale) values ('u', 'n', 'normalize', 'm', 0, 'p', 'ok', 'fr')`
    ],
    [
      'ai_usage.status',
      sql`insert into ai_usage (id, created_at, feature, model, cost_usd, pricing_version, status, locale) values ('u', 'n', 'normalize', 'm', 0, 'p', 'raro', 'es')`
    ],
    [
      'arrangements.imported_format',
      sql`insert into arrangements (id, song_id, name, origin, imported_format, document, schema_version, created_at, updated_at) values ('a', 's1', 'A', 'imported', 'pdf', '{}', 1, 'n', 'n')`
    ],
    [
      'midi_takes.mode',
      sql`insert into midi_takes (id, arrangement_id, number, mode, recorded_at, events) values ('t', 'a', 1, 'otro', 'n', '[]')`
    ]
  ])('CHECK rechaza valores fuera de la lista: %s', (_name, statement) => {
    const c = open()
    insertSong(c)
    c.db
      .insert(schema.arrangements)
      .values({
        id: 'a',
        songId: 's1',
        name: 'A',
        origin: 'created',
        document: {},
        schemaVersion: 1
      })
      .run()
    expect(sqliteErrorOf(() => c.db.run(statement))).toMatch(/CHECK constraint failed/)
  })
})
