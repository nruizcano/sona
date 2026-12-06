/**
 * Conexión a SQLite (ADR 0009 D1 y D5, ADR 0013 D2). **Único fichero que importa
 * el driver** (`better-sqlite3`): si algún día se pasa a `node:sqlite`, solo
 * cambia este fichero. El resto del código usa `SonaDatabase` (consultas tipadas
 * de Drizzle) o `RawSqlite` (SQL directo: migrador y copias de seguridad).
 *
 * better-sqlite3 es síncrono: se puede abrir antes de `app.whenReady()` para leer
 * el idioma del arranque (ADR 0012 D3).
 *
 * Abrir **no** migra: las migraciones las aplica `migrator.ts` desde el arranque
 * (`startup.ts`), con copia de seguridad previa (ADR 0013 D1–D3).
 */
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema'

/** Base de datos de Sona con su esquema (consultas tipadas de Drizzle). */
export type SonaDatabase = BetterSQLite3Database<typeof schema>

/** Ruta especial de SQLite para una BD en memoria (tests). */
export const IN_MEMORY = ':memory:'

/** Espera máxima ante un bloqueo de otra conexión antes de dar `SQLITE_BUSY`. */
export const DEFAULT_BUSY_TIMEOUT_MS = 5000

/** Sentencia preparada mínima (la cumplen better-sqlite3 y `node:sqlite`). */
export interface RawStatement {
  get(...params: unknown[]): unknown
  all(...params: unknown[]): unknown[]
  run(...params: unknown[]): { changes: number | bigint }
}

/**
 * Acceso mínimo a SQL directo (ADR 0013 D2). Lo usan el migrador y las copias
 * de seguridad, que así no dependen del driver. Los `PRAGMA` se ejecutan con
 * `prepare('PRAGMA …').get()/all()/run()`.
 */
export interface RawSqlite {
  /** Ejecuta una o varias sentencias sin parámetros. */
  exec(sql: string): void
  prepare(sql: string): RawStatement
}

export interface OpenDatabaseOptions {
  /** Ruta del fichero (`userData/sona.db`) o `IN_MEMORY`. */
  filePath: string
  /** Por defecto `DEFAULT_BUSY_TIMEOUT_MS`. */
  busyTimeoutMs?: number
}

export interface DatabaseConnection {
  readonly db: SonaDatabase
  /** La misma conexión, para SQL directo (migrador, copias). */
  readonly sqlite: RawSqlite
  /** Cierra la conexión. Se puede llamar más de una vez. */
  close(): void
}

/** Conexión de solo SQL directo (validar copias de seguridad). */
export interface RawConnection {
  readonly sqlite: RawSqlite
  close(): void
}

function wrap(sqlite: Database.Database): RawSqlite {
  return {
    exec: (sql) => {
      sqlite.exec(sql)
    },
    prepare: (sql) => sqlite.prepare(sql)
  }
}

/**
 * Abre la BD y aplica los ajustes de SQLite (ADR 0009 D5). Un fichero que no
 * es SQLite falla aquí, en el primer `PRAGMA` (`SQLITE_NOTADB`). Si algo falla,
 * cierra la conexión y lanza.
 */
export function openDatabase({
  filePath,
  busyTimeoutMs = DEFAULT_BUSY_TIMEOUT_MS
}: OpenDatabaseOptions): DatabaseConnection {
  if (filePath !== IN_MEMORY) mkdirSync(dirname(filePath), { recursive: true })
  const sqlite = new Database(filePath)
  try {
    // El primero: espera a otra conexión antes de fallar con SQLITE_BUSY.
    sqlite.pragma(`busy_timeout = ${Math.max(0, Math.trunc(busyTimeoutMs))}`)
    // WAL: lecturas y escrituras concurrentes y guardados rápidos (ADR 0002 D1).
    // En memoria no aplica (SQLite responde 'memory').
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('foreign_keys = ON')
    // Con WAL, NORMAL es seguro ante cierres inesperados de la app (solo un
    // corte de luz podría perder la última transacción) y mucho más rápido.
    sqlite.pragma('synchronous = NORMAL')

    const db = drizzle({ client: sqlite, schema })
    let open = true
    return {
      db,
      sqlite: wrap(sqlite),
      close: () => {
        if (!open) return
        open = false
        try {
          // Recomendado por SQLite antes de cerrar conexiones de larga duración.
          sqlite.pragma('optimize')
        } catch {
          // Cerrar es lo importante (p. ej. si la BD resultó estar dañada).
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

/** Abre un fichero SQLite existente en solo lectura (validar una copia, ADR 0013 D1). */
export function openReadonlyDatabase(filePath: string): RawConnection {
  const sqlite = new Database(filePath, { readonly: true, fileMustExist: true })
  let open = true
  return {
    sqlite: wrap(sqlite),
    close: () => {
      if (!open) return
      open = false
      sqlite.close()
    }
  }
}
