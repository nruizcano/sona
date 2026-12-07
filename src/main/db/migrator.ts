/**
 * Migrador propio (ADR 0013 D2). Sustituye a `migrate()` de Drizzle porque este
 * aplica todo dentro de una transacción con las claves foráneas activas: al
 * reconstruir una tabla (lo que genera drizzle-kit al cambiar una columna en
 * SQLite), el `DROP TABLE` dispara los `ON DELETE CASCADE`/`SET NULL` de las
 * tablas hijas y se pierden filas sin aviso. El `PRAGMA foreign_keys=OFF` que
 * mete drizzle-kit no hace nada dentro de una transacción.
 *
 * Este migrador sigue el procedimiento de 12 pasos de SQLite
 * (https://www.sqlite.org/lang_altertable.html#otheralter):
 * desactiva las FK **fuera** de la transacción, aplica las migraciones en una
 * sola transacción, comprueba `PRAGMA foreign_key_check` antes de confirmar y
 * vuelve a activar las FK.
 *
 * Es **intercambiable** con el de Drizzle 0.45: reutiliza `readMigrationFiles`
 * (mismo *journal*, mismos *hashes*) y la misma tabla `__drizzle_migrations`
 * con las mismas reglas de "pendiente" (lo comprueba `migrator.test.ts`). Al
 * pasar a Drizzle 1.0 hay que revisarlo (ADR 0009, ADR 0013 D2).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readMigrationFiles, type MigrationMeta } from 'drizzle-orm/migrator'
import type { RawSqlite } from './client'

/** Tabla de control de Drizzle 0.45 (no cambiar: la comparte con `migrate()`). */
export const MIGRATIONS_TABLE = '__drizzle_migrations'

/** Una migración del *journal* con su `tag` (nombre del fichero sin `.sql`). */
export interface Migration extends MigrationMeta {
  tag: string
}

export interface MigrationState {
  /** created_at de la última migración aplicada, o null si la BD es nueva. */
  lastAppliedMillis: number | null
  /** Migraciones del journal posteriores a la última aplicada, en orden. */
  pending: Migration[]
  /** La BD tiene una migración posterior a todas las de la app (versión más nueva). */
  newerThanApp: boolean
  /** tag de la última aplicada (del journal), para nombrar las copias. */
  lastAppliedTag: string | null
}

/** Error al aplicar migraciones. La transacción ya se ha deshecho. */
export class MigrationError extends Error {
  override readonly name = 'MigrationError'
  /** `FOREIGN_KEY_CHECK`, `NEWER_VERSION` o el código de SQLite. */
  readonly code: string
  /** tag de la migración que falló (o de la última del lote en `FOREIGN_KEY_CHECK`). */
  readonly migrationTag: string | undefined

  constructor(
    message: string,
    options: { code: string; migrationTag?: string | undefined; cause?: unknown }
  ) {
    super(message, { cause: options.cause })
    this.code = options.code
    this.migrationTag = options.migrationTag
  }
}

/**
 * Las migraciones se **confirmaron** (COMMIT hecho, la BD ya está migrada), pero
 * después no se pudieron volver a activar las claves foráneas en esta conexión.
 * No es una migración deshecha: quien llama debe cerrar la conexión y abrir otra
 * (`openDatabase` las activa), no presentarlo como `migration-failed`.
 */
export class ForeignKeysNotRestoredError extends Error {
  override readonly name = 'ForeignKeysNotRestoredError'
  readonly code = 'FOREIGN_KEYS_NOT_RESTORED'

  constructor(options: { cause?: unknown } = {}) {
    super('Migraciones aplicadas, pero no se pudieron volver a activar las claves foráneas', {
      cause: options.cause
    })
  }
}

interface JournalFile {
  entries: { tag: string; when: number }[]
}

/** Lee las migraciones de la carpeta (`*.sql` + `meta/_journal.json`), en orden. */
export function readMigrations(migrationsFolder: string): Migration[] {
  const metas = readMigrationFiles({ migrationsFolder })
  const journal = JSON.parse(
    readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')
  ) as JournalFile
  // readMigrationFiles recorre journal.entries en el mismo orden.
  return metas.map((meta, index) => {
    const entry = journal.entries[index]
    if (!entry || entry.when !== meta.folderMillis) {
      throw new Error('El journal de migraciones no coincide con readMigrationFiles')
    }
    return { ...meta, tag: entry.tag }
  })
}

function ensureMigrationsTable(sqlite: RawSqlite): void {
  // Solo se crea si falta: así no se escribe nada en una BD que no se va a tocar
  // (p. ej. la de una versión más nueva). Misma definición que Drizzle 0.45.
  const exists = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE)
  if (exists) return
  sqlite.exec(
    `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TABLE}" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`
  )
}

/** Estado de las migraciones de la BD respecto a las de la carpeta de la app. */
export function readMigrationState(sqlite: RawSqlite, migrationsFolder: string): MigrationState {
  const migrations = readMigrations(migrationsFolder)
  ensureMigrationsTable(sqlite)
  // Igual que Drizzle 0.45: cuenta solo la fila con el created_at más alto.
  const row = sqlite.prepare(`SELECT max(created_at) AS last FROM "${MIGRATIONS_TABLE}"`).get() as
    { last: number | string | null } | undefined
  const lastAppliedMillis = row?.last === null || row?.last === undefined ? null : Number(row.last)

  const pending =
    lastAppliedMillis === null
      ? migrations
      : migrations.filter((migration) => lastAppliedMillis < migration.folderMillis)
  const newestInApp = migrations.at(-1)?.folderMillis
  const newerThanApp =
    lastAppliedMillis !== null && (newestInApp === undefined || lastAppliedMillis > newestInApp)
  const lastAppliedTag =
    lastAppliedMillis === null
      ? null
      : (migrations.find((migration) => migration.folderMillis === lastAppliedMillis)?.tag ?? null)

  return { lastAppliedMillis, pending, newerThanApp, lastAppliedTag }
}

/** Estado de las migraciones de una copia, leído sin escribir nada (ADR 0017 D2). */
export interface BackupMigrationState {
  /** La copia tiene la tabla `__drizzle_migrations`. Sin ella, no es una copia válida. */
  hasMigrationsTable: boolean
  /** created_at de la última migración aplicada, o null si no hay ninguna. */
  lastAppliedMillis: number | null
  /** La copia tiene una migración posterior a todas las de la app (versión más nueva). */
  newerThanApp: boolean
  /** tag de la última aplicada (del journal de la app), o null si no la conoce. */
  lastAppliedTag: string | null
}

/**
 * Como `readMigrationState`, pero **sin escribir** (no crea la tabla de
 * control): sirve con una conexión `readonly`, para validar una copia antes
 * de restaurarla o para leer el *tag* de la BD actual sin tocarla.
 */
export function readBackupMigrationState(
  sqlite: RawSqlite,
  migrationsFolder: string
): BackupMigrationState {
  const migrations = readMigrations(migrationsFolder)
  const exists = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE)
  if (!exists) {
    return {
      hasMigrationsTable: false,
      lastAppliedMillis: null,
      newerThanApp: false,
      lastAppliedTag: null
    }
  }
  const row = sqlite.prepare(`SELECT max(created_at) AS last FROM "${MIGRATIONS_TABLE}"`).get() as
    { last: number | string | null } | undefined
  const lastAppliedMillis = row?.last === null || row?.last === undefined ? null : Number(row.last)
  const newestInApp = migrations.at(-1)?.folderMillis
  return {
    hasMigrationsTable: true,
    lastAppliedMillis,
    newerThanApp:
      lastAppliedMillis !== null && (newestInApp === undefined || lastAppliedMillis > newestInApp),
    lastAppliedTag:
      lastAppliedMillis === null
        ? null
        : (migrations.find((migration) => migration.folderMillis === lastAppliedMillis)?.tag ??
          null)
  }
}

/** Trozos de una migración (`--> statement-breakpoint`), sin los vacíos. */
function statementsOf(migration: MigrationMeta): string[] {
  return migration.sql.filter((statement) => statement.trim() !== '')
}

function sqliteCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : 'UNKNOWN'
}

interface ForeignKeyViolation {
  table: string
  parent: string
}

function foreignKeysEnabled(sqlite: RawSqlite): boolean {
  const row = sqlite.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number } | undefined
  return row?.foreign_keys === 1
}

/**
 * Aplica `pending` como el procedimiento de 12 pasos de SQLite: o todas o
 * ninguna. Si falla antes de confirmar, lanza `MigrationError` (con la
 * transacción ya deshecha). Si se confirmó pero las FK no vuelven a quedar
 * activas, lanza `ForeignKeysNotRestoredError` (la BD **sí** está migrada). No
 * se puede llamar dentro de una transacción.
 */
export function applyMigrations(sqlite: RawSqlite, pending: readonly Migration[]): void {
  if (pending.length === 0) return
  ensureMigrationsTable(sqlite)

  let failure: unknown = null
  let restoreError: unknown = null
  // 1. Fuera de la transacción: dentro, SQLite lo ignora.
  sqlite.prepare('PRAGMA foreign_keys = OFF').run()
  try {
    // 2. Pide el bloqueo de escritura desde el principio.
    try {
      sqlite.exec('BEGIN IMMEDIATE')
    } catch (error) {
      throw new MigrationError('No se pudo empezar la transacción de migración', {
        code: sqliteCode(error),
        migrationTag: pending[0]?.tag,
        cause: error
      })
    }

    let current: Migration | undefined
    try {
      // 3. Cada migración y su fila en la tabla de control.
      const record = sqlite.prepare(
        `INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`
      )
      for (const migration of pending) {
        current = migration
        for (const statement of statementsOf(migration)) sqlite.exec(statement)
        record.run(migration.hash, migration.folderMillis)
      }
      current = pending.at(-1)

      // 4. Ninguna fila huérfana. Solo tabla y tabla padre: nunca datos.
      const violations = sqlite.prepare('PRAGMA foreign_key_check').all() as ForeignKeyViolation[]
      if (violations.length > 0) {
        const where = [...new Set(violations.map((v) => `${v.table} → ${v.parent}`))].join(', ')
        throw new MigrationError(`Claves foráneas rotas tras migrar: ${where}`, {
          code: 'FOREIGN_KEY_CHECK',
          migrationTag: current?.tag
        })
      }

      // 5. Confirmar.
      sqlite.exec('COMMIT')
    } catch (error) {
      try {
        sqlite.exec('ROLLBACK')
      } catch {
        // SQLite ya la deshizo (p. ej. tras SQLITE_FULL): no hay transacción abierta.
      }
      if (error instanceof MigrationError) throw error
      throw new MigrationError(
        `La migración ${current?.tag ?? '?'} falló: ${(error as Error).message}`,
        { code: sqliteCode(error), migrationTag: current?.tag, cause: error }
      )
    }
  } catch (error) {
    failure = error
  } finally {
    // 6. Volver a activar las FK, pase lo que pase.
    try {
      sqlite.prepare('PRAGMA foreign_keys = ON').run()
    } catch (error) {
      restoreError = error
    }
  }
  // Si la migración falló, eso es lo que importa (se deshizo): la conexión se
  // cierra igualmente y la siguiente vuelve a activar las FK al abrir.
  if (failure) {
    throw failure instanceof Error
      ? failure
      : new MigrationError('Error desconocido al migrar', { code: 'UNKNOWN', cause: failure })
  }
  // COMMIT hecho: un fallo aquí no deshace nada, así que no es un MigrationError.
  if (restoreError) throw new ForeignKeysNotRestoredError({ cause: restoreError })
  let enabled: boolean
  try {
    enabled = foreignKeysEnabled(sqlite)
  } catch (error) {
    throw new ForeignKeysNotRestoredError({ cause: error })
  }
  if (!enabled) throw new ForeignKeysNotRestoredError()
}

/** Lee el estado y aplica lo pendiente (tests y BD en memoria). Lanza si la BD es más nueva. */
export function migrateToLatest(sqlite: RawSqlite, migrationsFolder: string): MigrationState {
  const state = readMigrationState(sqlite, migrationsFolder)
  if (state.newerThanApp) {
    throw new MigrationError('La BD es de una versión más nueva de la app', {
      code: 'NEWER_VERSION'
    })
  }
  applyMigrations(sqlite, state.pending)
  return state
}
