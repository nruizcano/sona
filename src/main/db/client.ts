/**
 * Conexión a SQLite (ADR 0009 D1 y D5). **Único fichero que importa el driver**
 * (`better-sqlite3`): si algún día se pasa a `node:sqlite`, solo cambia este
 * fichero. El resto del código usa el tipo `SonaDatabase` y el esquema.
 *
 * better-sqlite3 es síncrono: se puede abrir antes de `app.whenReady()` para leer
 * el idioma del arranque (ADR 0012 D3).
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import * as schema from './schema'

/** Base de datos de Sona con su esquema (consultas tipadas de Drizzle). */
export type SonaDatabase = BetterSQLite3Database<typeof schema>

/** Ruta especial de SQLite para una BD en memoria (tests). */
export const IN_MEMORY = ':memory:'

export interface OpenDatabaseOptions {
  /** Ruta del fichero (`userData/sona.db`) o `IN_MEMORY`. */
  filePath: string
  /** Carpeta con las migraciones de drizzle-kit (`*.sql` y `meta/_journal.json`). */
  migrationsFolder: string
}

export interface DatabaseConnection {
  readonly db: SonaDatabase
  /** Cierra la conexión. Se puede llamar más de una vez. */
  close(): void
}

/**
 * Abre la BD, aplica los ajustes de SQLite y las migraciones pendientes (en una
 * transacción: o se aplican todas o ninguna). Si algo falla, cierra la conexión
 * y lanza.
 */
export function openDatabase({
  filePath,
  migrationsFolder
}: OpenDatabaseOptions): DatabaseConnection {
  if (filePath !== IN_MEMORY) mkdirSync(dirname(filePath), { recursive: true })
  const sqlite = new Database(filePath)
  try {
    // WAL: lecturas y escrituras concurrentes y guardados rápidos (ADR 0002 D1).
    // En memoria no aplica (SQLite responde 'memory').
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('foreign_keys = ON')
    sqlite.pragma('busy_timeout = 5000')
    // Con WAL, NORMAL es seguro ante cierres inesperados de la app (solo un
    // corte de luz podría perder la última transacción) y mucho más rápido.
    sqlite.pragma('synchronous = NORMAL')

    const db = drizzle({ client: sqlite, schema })
    migrate(db, { migrationsFolder })

    let open = true
    return {
      db,
      close: () => {
        if (!open) return
        open = false
        try {
          // Recomendado por SQLite antes de cerrar conexiones de larga duración.
          sqlite.pragma('optimize')
        } finally {
          sqlite.close()
        }
      }
    }
  } catch (error) {
    sqlite.close()
    throw error
  }
}
