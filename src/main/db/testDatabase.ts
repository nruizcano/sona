/**
 * BD con todas las migraciones aplicadas (migrador de la ADR 0013 D2), para los
 * tests del proyecto `node` de Vitest (ADR 0009 D5, ADR 0011). Solo la importan
 * los tests.
 */
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IN_MEMORY, openDatabase, type DatabaseConnection } from './client'
import { migrateToLatest } from './migrator'

/** Carpeta de las migraciones en el repo (en la app, `out/main/migrations`). */
export const SOURCE_MIGRATIONS_FOLDER = join(import.meta.dirname, 'migrations')

/**
 * Migraciones de ejemplo generadas con drizzle-kit 0.31 (ADR 0013, "Pruebas
 * realizadas"): `0000_init` crea `songs`, `arrangements → songs` (CASCADE),
 * `takes → arrangements` (CASCADE) y `field_values → songs` (SET NULL);
 * `0001_title_default` añade `.default('')` a `songs.title`, lo que obliga a
 * reconstruir `songs` (la tabla padre).
 */
export const FK_REBUILD_FIXTURE_FOLDER = join(import.meta.dirname, '__fixtures__', 'fk-rebuild')

export interface ExtraMigration {
  tag: string
  sql: string
}

interface Journal {
  entries: { idx: number; version: string; when: number; tag: string; breakpoints: boolean }[]
}

/**
 * Copia una carpeta de migraciones a `targetDir` y le añade `extra` (cada una
 * un segundo después de la anterior), como si la app trajera migraciones nuevas.
 */
export function createMigrationsFolder(
  targetDir: string,
  extra: readonly ExtraMigration[],
  base = SOURCE_MIGRATIONS_FOLDER
): string {
  cpSync(base, targetDir, { recursive: true })
  const journalPath = join(targetDir, 'meta', '_journal.json')
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as Journal
  let when = journal.entries.at(-1)?.when ?? Date.now()
  for (const migration of extra) {
    when += 1000
    journal.entries.push({
      idx: journal.entries.length,
      version: '6',
      when,
      tag: migration.tag,
      breakpoints: true
    })
    writeFileSync(join(targetDir, `${migration.tag}.sql`), migration.sql, 'utf8')
  }
  writeFileSync(journalPath, JSON.stringify(journal, null, 2), 'utf8')
  return targetDir
}

/** Abre (o crea) la BD y aplica las migraciones de `migrationsFolder`. Si falla, la cierra y lanza. */
export function openMigratedDatabase(
  filePath: string,
  migrationsFolder = SOURCE_MIGRATIONS_FOLDER
): DatabaseConnection {
  const connection = openDatabase({ filePath })
  try {
    migrateToLatest(connection.sqlite, migrationsFolder)
    return connection
  } catch (error) {
    connection.close()
    throw error
  }
}

export function openTestDatabase(): DatabaseConnection {
  return openMigratedDatabase(IN_MEMORY)
}

/** Tags de las migraciones reales, en orden (del *journal* de `SOURCE_MIGRATIONS_FOLDER`). */
export const REAL_MIGRATION_TAGS: readonly string[] = (
  JSON.parse(
    readFileSync(join(SOURCE_MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8')
  ) as Journal
).entries.map((entry) => entry.tag)

/** Número de migraciones reales: las que tiene una BD recién creada. */
export const REAL_MIGRATION_COUNT = REAL_MIGRATION_TAGS.length

/** Tag de la última migración real (el que llevan las copias de una BD al día). */
export const LATEST_MIGRATION_TAG = REAL_MIGRATION_TAGS.at(-1) ?? ''
