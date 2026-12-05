/**
 * Conservación de datos con las migraciones **reales** (ADR 0013 D2).
 *
 * Crea una BD en el estado de `0000_init`, inserta al menos una fila en cada
 * tabla con todas las claves foráneas rellenas (`seedV0`) y aplica las
 * migraciones siguientes **de una en una**. Después de cada una comprueba:
 * - el número de filas de cada tabla que existía no cambia,
 * - ninguna FK que estaba rellena pasa a NULL,
 * - `PRAGMA foreign_key_check` vacío e `integrity_check = ok`,
 * salvo lo declarado en `EXPECTED_DATA_CHANGES`.
 *
 * **Al añadir una migración:**
 * - Si crea una tabla, añade su semilla en `SEED_AFTER['<tag>']` (lo exige el
 *   último test: todas las tablas deben tener filas y FK rellenas).
 * - Si borra o cambia filas **a propósito** (p. ej. elimina una columna o una
 *   tabla), decláralo en `EXPECTED_DATA_CHANGES['<tag>']` con su motivo.
 *
 * Las semillas usan SQL directo con las columnas de **ese** momento del esquema
 * (no el esquema de Drizzle, que cambia con las migraciones).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { IN_MEMORY, openDatabase, type DatabaseConnection, type RawSqlite } from './client'
import { applyMigrations, MIGRATIONS_TABLE, readMigrations } from './migrator'
import { SOURCE_MIGRATIONS_FOLDER } from './testDatabase'

/** Cambio de datos esperado en una migración (tabla o `tabla.columna_fk`). */
interface ExpectedDataChange {
  /** `songs` (nº de filas o la tabla entera) o `songs.mbid` (FK que pasa a NULL). */
  target: string
  reason: string
}

/** Lista explícita de excepciones, por tag de migración. Hoy vacía. */
const EXPECTED_DATA_CHANGES: Readonly<Record<string, readonly ExpectedDataChange[]>> = {}

/** Semilla del estado `0000_init`: una fila en cada tabla, todas las FK rellenas. */
function seedV0(sqlite: RawSqlite): void {
  sqlite.exec(`
    INSERT INTO songs (id, kind, title, title_norm, created_at, updated_at)
      VALUES ('song-1', 'cover', 'Canción', 'cancion', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    INSERT INTO ai_usage (id, created_at, feature, song_id, model, cost_usd, pricing_version, status, locale)
      VALUES ('ai-1', '2026-01-01T00:00:00.000Z', 'song.context', 'song-1', 'modelo', 0.01, 'v1', 'ok', 'es');
    INSERT INTO song_field_values (id, song_id, field, value, provenance_kind, fetched_at, ai_usage_id)
      VALUES ('sfv-1', 'song-1', 'key', '"C"', 'ai', '2026-01-01T00:00:00.000Z', 'ai-1');
    INSERT INTO arrangements (id, song_id, name, origin, document, schema_version, created_at, updated_at)
      VALUES ('arr-1', 'song-1', 'Arreglo', 'created', '{}', 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    INSERT INTO midi_takes (id, arrangement_id, number, mode, recorded_at, events)
      VALUES ('take-1', 'arr-1', 1, 'free', '2026-01-01T00:00:00.000Z', '[]');
    INSERT INTO api_cache (key, provider, response, fetched_at, expires_at)
      VALUES ('k', 'MusicBrainz', '{}', '2026-01-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z');
    INSERT INTO settings (key, value, updated_at) VALUES ('ui.locale', 'es', '2026-01-01T00:00:00.000Z');
  `)
}

/** Semillas de las tablas que creen las migraciones posteriores, por tag. */
const SEED_AFTER: Readonly<Record<string, (sqlite: RawSqlite) => void>> = {}

// --- Instantánea de los datos -------------------------------------------------

interface DataSnapshot {
  /** Filas por tabla. */
  rows: Record<string, number>
  /** Filas con la FK rellena, por `tabla.columna`. */
  filledForeignKeys: Record<string, number>
}

function userTables(sqlite: RawSqlite): string[] {
  return (
    sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ? ORDER BY name"
      )
      .all(MIGRATIONS_TABLE) as { name: string }[]
  ).map((row) => row.name)
}

const quote = (identifier: string): string => `"${identifier.replaceAll('"', '""')}"`

function snapshotData(sqlite: RawSqlite): DataSnapshot {
  const snapshot: DataSnapshot = { rows: {}, filledForeignKeys: {} }
  for (const table of userTables(sqlite)) {
    snapshot.rows[table] = (
      sqlite.prepare(`SELECT count(*) AS n FROM ${quote(table)}`).get() as { n: number }
    ).n
    const foreignKeys = sqlite
      .prepare('SELECT "from" AS col FROM pragma_foreign_key_list(?)')
      .all(table) as { col: string }[]
    for (const { col } of foreignKeys) {
      snapshot.filledForeignKeys[`${table}.${col}`] = (
        sqlite
          .prepare(`SELECT count(*) AS n FROM ${quote(table)} WHERE ${quote(col)} IS NOT NULL`)
          .get() as { n: number }
      ).n
    }
  }
  return snapshot
}

/** Diferencias de `after` respecto a `before` que no estén en `allowed`. */
function dataLosses(
  before: DataSnapshot,
  after: DataSnapshot,
  allowed: readonly ExpectedDataChange[] = []
): string[] {
  const isAllowed = (target: string): boolean => allowed.some((change) => change.target === target)
  const problems: string[] = []
  for (const [table, count] of Object.entries(before.rows)) {
    if (isAllowed(table)) continue
    const now = after.rows[table]
    if (now === undefined) problems.push(`${table}: la tabla ha desaparecido`)
    else if (now !== count) problems.push(`${table}: ${count} → ${now} filas`)
  }
  for (const [column, count] of Object.entries(before.filledForeignKeys)) {
    if (isAllowed(column) || isAllowed(column.split('.')[0] ?? '')) continue
    const now = after.filledForeignKeys[column]
    if (now !== undefined && now < count) problems.push(`${column}: ${count} → ${now} FK rellenas`)
  }
  return problems
}

function integrity(sqlite: RawSqlite): { foreignKeyCheck: unknown[]; integrityCheck: string[] } {
  return {
    foreignKeyCheck: sqlite.prepare('PRAGMA foreign_key_check').all(),
    integrityCheck: (
      sqlite.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[]
    ).map((row) => row.integrity_check)
  }
}

// --- Tests --------------------------------------------------------------------

let connection: DatabaseConnection
let sqlite: RawSqlite
beforeEach(() => {
  connection = openDatabase({ filePath: IN_MEMORY })
  sqlite = connection.sqlite
})
afterEach(() => {
  connection.close()
})

const migrations = readMigrations(SOURCE_MIGRATIONS_FOLDER)
const [initial, ...later] = migrations

describe('migraciones reales: conservación de datos (ADR 0013 D2)', () => {
  it('la primera es 0000_init', () => {
    expect(initial?.tag).toBe('0000_init')
  })

  it('las excepciones y semillas apuntan a migraciones que existen', () => {
    const tags = migrations.map((m) => m.tag)
    for (const tag of [...Object.keys(EXPECTED_DATA_CHANGES), ...Object.keys(SEED_AFTER)]) {
      expect(tags, `tag desconocido: ${tag}`).toContain(tag)
    }
    for (const changes of Object.values(EXPECTED_DATA_CHANGES)) {
      for (const change of changes) expect(change.reason.trim(), change.target).not.toBe('')
    }
  })

  it('la comprobación detecta filas perdidas y FK que pasan a NULL', () => {
    applyMigrations(sqlite, initial ? [initial] : [])
    seedV0(sqlite)
    const before = snapshotData(sqlite)
    sqlite.exec('UPDATE ai_usage SET song_id = NULL; DELETE FROM midi_takes;')
    const after = snapshotData(sqlite)
    expect(dataLosses(before, after)).toEqual([
      'midi_takes: 1 → 0 filas',
      'ai_usage.song_id: 1 → 0 FK rellenas',
      'midi_takes.arrangement_id: 1 → 0 FK rellenas'
    ])
    expect(
      dataLosses(before, after, [
        { target: 'midi_takes', reason: 'x' },
        { target: 'ai_usage.song_id', reason: 'x' }
      ])
    ).toEqual([])
  })

  it.each(later.map((migration) => [migration.tag, migration] as const))(
    '%s conserva los datos',
    (tag) => {
      applyMigrations(sqlite, initial ? [initial] : [])
      seedV0(sqlite)
      for (const migration of later) {
        const before = snapshotData(sqlite)
        applyMigrations(sqlite, [migration])
        if (migration.tag === tag) {
          expect(dataLosses(before, snapshotData(sqlite), EXPECTED_DATA_CHANGES[tag])).toEqual([])
          expect(integrity(sqlite)).toEqual({ foreignKeyCheck: [], integrityCheck: ['ok'] })
          return
        }
        SEED_AFTER[migration.tag]?.(sqlite)
      }
    }
  )

  it('las semillas cubren todas las tablas y todas las FK (amplía SEED_AFTER al crear una tabla)', () => {
    applyMigrations(sqlite, initial ? [initial] : [])
    seedV0(sqlite)
    for (const migration of later) {
      applyMigrations(sqlite, [migration])
      SEED_AFTER[migration.tag]?.(sqlite)
    }
    const snapshot = snapshotData(sqlite)
    const empty = [
      ...Object.entries(snapshot.rows).filter(([, n]) => n === 0),
      ...Object.entries(snapshot.filledForeignKeys).filter(([, n]) => n === 0)
    ].map(([name]) => name)
    expect(empty).toEqual([])
    expect(integrity(sqlite)).toEqual({ foreignKeyCheck: [], integrityCheck: ['ok'] })
  })
})
