/**
 * Migrador propio (ADR 0013 D2). Reproduce las pruebas 2, 4, 5, 6 y 7 de la ADR
 * con las migraciones de `__fixtures__/fk-rebuild/` (generadas con drizzle-kit):
 * la 0001 reconstruye `songs`, que tiene hijas en CASCADE y en SET NULL.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// eslint-disable-next-line no-restricted-imports -- se compara con el migrador de Drizzle (pruebas 2 y 5 de la ADR 0013)
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { IN_MEMORY, openDatabase, type DatabaseConnection, type RawSqlite } from './client'
import {
  applyMigrations,
  ForeignKeysNotRestoredError,
  migrateToLatest,
  MigrationError,
  MIGRATIONS_TABLE,
  readMigrations,
  readMigrationState
} from './migrator'
import {
  createMigrationsFolder,
  FK_REBUILD_FIXTURE_FOLDER,
  SOURCE_MIGRATIONS_FOLDER
} from './testDatabase'

let connection: DatabaseConnection
let sqlite: RawSqlite
let tempDir: string | undefined

beforeEach(() => {
  connection = openDatabase({ filePath: IN_MEMORY })
  sqlite = connection.sqlite
})
afterEach(() => {
  connection.close()
  if (tempDir) rmSync(tempDir, { recursive: true, force: true })
  tempDir = undefined
})

function tempFolder(): string {
  tempDir = mkdtempSync(join(tmpdir(), 'sona-migrator-'))
  return tempDir
}

/** Aplica solo la 0000 del fixture e inserta 2 filas en cada tabla, con todas las FK rellenas. */
function setUpV0(): void {
  const state = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER)
  applyMigrations(sqlite, state.pending.slice(0, 1))
  sqlite.exec(`
    INSERT INTO songs (id, title) VALUES ('s1', 'Uno'), ('s2', 'Dos');
    INSERT INTO arrangements (id, song_id, name) VALUES ('a1', 's1', 'A'), ('a2', 's2', 'B');
    INSERT INTO takes (id, arrangement_id, number) VALUES ('t1', 'a1', 1), ('t2', 'a2', 1);
    INSERT INTO field_values (id, song_id, value) VALUES ('f1', 's1', 'x'), ('f2', 's2', 'y');
  `)
}

function count(sql: string): number {
  return (sqlite.prepare(sql).get() as { n: number }).n
}

function dataCounts() {
  return {
    songs: count('SELECT count(*) AS n FROM songs'),
    arrangements: count('SELECT count(*) AS n FROM arrangements'),
    takes: count('SELECT count(*) AS n FROM takes'),
    fieldValuesWithSong: count('SELECT count(*) AS n FROM field_values WHERE song_id IS NOT NULL')
  }
}

const INTACT = { songs: 2, arrangements: 2, takes: 2, fieldValuesWithSong: 2 }

function appliedMigrations(): number {
  return count(`SELECT count(*) AS n FROM "${MIGRATIONS_TABLE}"`)
}

/**
 * `sqlite` con un fallo simulado al volver a activar las FK (paso 6):
 * `'throw'` lanza; `'ignore'` no hace nada y la conexión se queda sin FK.
 */
function failingForeignKeysOn(mode: 'throw' | 'ignore'): RawSqlite {
  return {
    exec: (sql) => {
      sqlite.exec(sql)
    },
    prepare: (sql) => {
      if (sql !== 'PRAGMA foreign_keys = ON') return sqlite.prepare(sql)
      if (mode === 'throw') throw new Error('fallo simulado al reactivar las FK')
      return { get: () => undefined, all: () => [], run: () => ({ changes: 0 }) }
    }
  }
}

function foreignKeysOn(): boolean {
  return (
    (sqlite.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys === 1
  )
}

describe('readMigrations', () => {
  it('lee las migraciones del journal con su tag y en orden', () => {
    const migrations = readMigrations(FK_REBUILD_FIXTURE_FOLDER)
    expect(migrations.map((m) => m.tag)).toEqual(['0000_init', '0001_title_default'])
    expect(migrations[0]?.folderMillis).toBeLessThan(migrations[1]?.folderMillis ?? 0)
    expect(migrations[0]?.hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('las migraciones reales empiezan por 0000_init', () => {
    expect(readMigrations(SOURCE_MIGRATIONS_FOLDER)[0]?.tag).toBe('0000_init')
  })
})

describe('readMigrationState', () => {
  it('BD nueva: nada aplicado y todo pendiente', () => {
    const state = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER)
    expect(state).toMatchObject({ lastAppliedMillis: null, newerThanApp: false })
    expect(state.lastAppliedTag).toBeNull()
    expect(state.pending.map((m) => m.tag)).toEqual(['0000_init', '0001_title_default'])
  })

  it('con la 0000 aplicada: pendiente solo la 0001 y tag de la última', () => {
    setUpV0()
    const state = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER)
    expect(state.pending.map((m) => m.tag)).toEqual(['0001_title_default'])
    expect(state.lastAppliedTag).toBe('0000_init')
    expect(state.lastAppliedMillis).toBe(readMigrations(FK_REBUILD_FIXTURE_FOLDER)[0]?.folderMillis)
  })

  it('detecta una BD de una versión más nueva (prueba 7)', () => {
    setUpV0()
    applyMigrations(sqlite, readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending)
    const newest = readMigrations(FK_REBUILD_FIXTURE_FOLDER).at(-1)?.folderMillis ?? 0
    sqlite
      .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
      .run('futura', newest + 1)
    const state = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER)
    expect(state.newerThanApp).toBe(true)
    expect(state.pending).toEqual([])
    expect(state.lastAppliedTag).toBeNull()
    expect(() => migrateToLatest(sqlite, FK_REBUILD_FIXTURE_FOLDER)).toThrow(MigrationError)
  })

  it('...y Drizzle no la detecta (prueba 7): por eso se comprueba aparte', () => {
    setUpV0()
    applyMigrations(sqlite, readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending)
    sqlite
      .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
      .run('futura', Number.MAX_SAFE_INTEGER)
    expect(() =>
      migrate(connection.db, { migrationsFolder: FK_REBUILD_FIXTURE_FOLDER })
    ).not.toThrow()
  })
})

describe('applyMigrations', () => {
  it('con migrate() de Drizzle se pierden las hijas al reconstruir la tabla padre (prueba 2)', () => {
    // Documenta el problema que resuelve el migrador propio. Si algún día deja de
    // pasar, Drizzle ha cambiado su migrador: revisar la ADR 0013 D2.
    setUpV0()
    migrate(connection.db, { migrationsFolder: FK_REBUILD_FIXTURE_FOLDER })
    expect(dataCounts()).toEqual({ songs: 2, arrangements: 0, takes: 0, fieldValuesWithSong: 0 })
  })

  it('reconstruye la tabla padre sin perder ninguna fila hija (prueba 4)', () => {
    setUpV0()
    applyMigrations(sqlite, readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending)
    expect(dataCounts()).toEqual(INTACT)
    expect(appliedMigrations()).toBe(2)
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    expect(foreignKeysOn()).toBe(true)
    // La reconstrucción se ha aplicado de verdad (DEFAULT '').
    sqlite.exec("INSERT INTO songs (id) VALUES ('s3')")
    expect(sqlite.prepare("SELECT title FROM songs WHERE id = 's3'").get()).toEqual({ title: '' })
    // Y las FK siguen funcionando: borrar una canción borra en cascada.
    sqlite.exec("DELETE FROM songs WHERE id = 's1'")
    expect(dataCounts()).toEqual({ songs: 2, arrangements: 1, takes: 1, fieldValuesWithSong: 1 })
  })

  it('después, migrate() de Drizzle reconoce lo aplicado y no repite nada (prueba 5)', () => {
    setUpV0()
    applyMigrations(sqlite, readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending)
    migrate(connection.db, { migrationsFolder: FK_REBUILD_FIXTURE_FOLDER })
    expect(appliedMigrations()).toBe(2)
    expect(dataCounts()).toEqual(INTACT)
    // Y al revés: tras Drizzle, el migrador propio no ve nada pendiente.
    expect(readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending).toEqual([])
  })

  it('una fila huérfana provoca ROLLBACK y la BD no cambia (prueba 6)', () => {
    setUpV0()
    sqlite.prepare('PRAGMA foreign_keys = OFF').run()
    sqlite.exec("INSERT INTO arrangements (id, song_id, name) VALUES ('a9', 'no-existe', 'X')")
    sqlite.prepare('PRAGMA foreign_keys = ON').run()

    const pending = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending
    let error: unknown
    try {
      applyMigrations(sqlite, pending)
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(MigrationError)
    expect(error).toMatchObject({ code: 'FOREIGN_KEY_CHECK', migrationTag: '0001_title_default' })
    // Tabla y tabla padre, sin datos de las filas.
    expect((error as Error).message).toContain('arrangements → songs')
    expect((error as Error).message).not.toContain('a9')

    expect(appliedMigrations()).toBe(1)
    // songs sigue sin DEFAULT: la reconstrucción se deshizo.
    expect(() => sqlite.exec("INSERT INTO songs (id) VALUES ('s3')")).toThrow(/NOT NULL/)
    expect(count('SELECT count(*) AS n FROM arrangements')).toBe(3)
    expect(foreignKeysOn()).toBe(true)
  })

  it('una sentencia que falla deshace todo el lote y dice qué migración falló', () => {
    const folder = createMigrationsFolder(
      tempFolder(),
      [
        { tag: '0002_ok', sql: 'CREATE TABLE extra (id text PRIMARY KEY);' },
        { tag: '0003_broken', sql: 'ALTER TABLE no_existe ADD COLUMN x text;' }
      ],
      FK_REBUILD_FIXTURE_FOLDER
    )
    const state = readMigrationState(sqlite, folder)
    applyMigrations(sqlite, state.pending.slice(0, 1))
    sqlite.exec("INSERT INTO songs (id, title) VALUES ('s1', 'Uno')")

    const pending = readMigrationState(sqlite, folder).pending
    expect(pending.map((m) => m.tag)).toEqual(['0001_title_default', '0002_ok', '0003_broken'])
    expect(() => applyMigrations(sqlite, pending)).toThrow(
      expect.objectContaining({ code: 'SQLITE_ERROR', migrationTag: '0003_broken' })
    )
    expect(appliedMigrations()).toBe(1)
    expect(count("SELECT count(*) AS n FROM sqlite_master WHERE name = 'extra'")).toBe(0)
    expect(count('SELECT count(*) AS n FROM songs')).toBe(1)
    expect(foreignKeysOn()).toBe(true)
  })

  it.each(['throw', 'ignore'] as const)(
    'si las FK no se reactivan tras el COMMIT (%s), la BD queda migrada y no es un MigrationError',
    (mode) => {
      setUpV0()
      const pending = readMigrationState(sqlite, FK_REBUILD_FIXTURE_FOLDER).pending
      let error: unknown
      try {
        applyMigrations(failingForeignKeysOn(mode), pending)
      } catch (caught) {
        error = caught
      }
      expect(error).toBeInstanceOf(ForeignKeysNotRestoredError)
      expect(error).not.toBeInstanceOf(MigrationError)
      expect(error).toMatchObject({ code: 'FOREIGN_KEYS_NOT_RESTORED' })
      // El COMMIT se hizo: las dos migraciones están aplicadas y los datos intactos.
      expect(appliedMigrations()).toBe(2)
      expect(dataCounts()).toEqual(INTACT)
      expect(foreignKeysOn()).toBe(false)
    }
  )

  it('si falla la migración y además no se reactivan las FK, sigue siendo el error de la migración', () => {
    const folder = createMigrationsFolder(
      tempFolder(),
      [{ tag: '0002_broken', sql: 'ALTER TABLE no_existe ADD COLUMN x text;' }],
      FK_REBUILD_FIXTURE_FOLDER
    )
    setUpV0()
    const pending = readMigrationState(sqlite, folder).pending
    expect(() => applyMigrations(failingForeignKeysOn('throw'), pending)).toThrow(
      expect.objectContaining({
        name: 'MigrationError',
        code: 'SQLITE_ERROR',
        migrationTag: '0002_broken'
      })
    )
    expect(appliedMigrations()).toBe(1)
  })

  it('sin pendientes no hace nada', () => {
    expect(() => applyMigrations(sqlite, [])).not.toThrow()
    expect(foreignKeysOn()).toBe(true)
  })

  it('las migraciones reales se aplican sobre una BD nueva', () => {
    const state = migrateToLatest(sqlite, SOURCE_MIGRATIONS_FOLDER)
    expect(state.lastAppliedMillis).toBeNull()
    expect(appliedMigrations()).toBe(readMigrations(SOURCE_MIGRATIONS_FOLDER).length)
    expect(readMigrationState(sqlite, SOURCE_MIGRATIONS_FOLDER).pending).toEqual([])
  })
})
