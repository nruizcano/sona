/**
 * BD en memoria con todas las migraciones aplicadas, para los tests del proyecto
 * `node` de Vitest (ADR 0009 D5, ADR 0011). Solo la importan los tests.
 */
import { join } from 'node:path'
import { IN_MEMORY, openDatabase, type DatabaseConnection } from './client'

/** Carpeta de las migraciones en el repo (en la app, `out/main/migrations`). */
export const SOURCE_MIGRATIONS_FOLDER = join(import.meta.dirname, 'migrations')

export function openTestDatabase(): DatabaseConnection {
  return openDatabase({ filePath: IN_MEMORY, migrationsFolder: SOURCE_MIGRATIONS_FOLDER })
}
