/**
 * Arranque del almacenamiento. Se llama **antes de `app.whenReady()`** y antes
 * del idioma (ADR 0012 D3), porque `ui.locale` se lee de la tabla `settings`:
 *
 * 1. Abre `userData/sona.db` y aplica las migraciones pendientes (ADR 0009 D5).
 * 2. Copia una vez `userData/settings.json` (ajustes anteriores a la BD) a la
 *    tabla `settings` y borra el fichero (`settings/legacyFile.ts`).
 * 3. Devuelve el `SettingsStore` de SQLite.
 *
 * Si la BD no se puede abrir, la app arranca igual en modo degradado: ajustes en
 * memoria con los valores de `settings.json` si aún existe (sin borrarlo), para
 * que el idioma siga funcionando. Nada se pierde: el fichero y la BD se quedan
 * como estaban.
 *
 * Sin Electron: recibe las rutas para poder testearlo.
 */
import { join } from 'node:path'
import { migrateLegacySettingsFile, readLegacySettingsFile } from '../settings/legacyFile'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import { openDatabase, type DatabaseConnection, type OpenDatabaseOptions } from './client'
import { createSqliteSettingsStore, insertMissingSettings } from './repositories/settings'

export const DATABASE_FILE_NAME = 'sona.db'
export const LEGACY_SETTINGS_FILE_NAME = 'settings.json'

export interface StorageLogger {
  warn: (message: string, ...extra: unknown[]) => void
  error: (message: string, ...extra: unknown[]) => void
}

export interface StorageStartupOptions {
  /** `app.getPath('userData')`. */
  userDataDir: string
  /** Carpeta de las migraciones (`out/main/migrations` en la app). */
  migrationsFolder: string
  logger?: StorageLogger
  /** Para los tests. */
  open?: (options: OpenDatabaseOptions) => DatabaseConnection
}

export interface StorageRuntime {
  /** null si la BD no se pudo abrir (modo degradado). */
  readonly database: DatabaseConnection | null
  readonly settings: SettingsStore
  /** Cierra la BD (al salir de la app). Se puede llamar más de una vez. */
  close(): void
}

function errorSummary(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code
    return code ? `${error.name} ${code}` : `${error.name}: ${error.message}`
  }
  return String(error)
}

export function startStorage({
  userDataDir,
  migrationsFolder,
  logger = console,
  open = openDatabase
}: StorageStartupOptions): StorageRuntime {
  const legacyPath = join(userDataDir, LEGACY_SETTINGS_FILE_NAME)

  let database: DatabaseConnection
  try {
    database = open({ filePath: join(userDataDir, DATABASE_FILE_NAME), migrationsFolder })
  } catch (error) {
    // Sin la ruta (lleva el nombre de usuario de Windows) ni datos.
    logger.error('db: no se pudo abrir la base de datos; ajustes en memoria', errorSummary(error))
    return { database: null, settings: degradedSettings(legacyPath, logger), close: () => {} }
  }

  const { db } = database
  migrateLegacySettingsFile({
    filePath: legacyPath,
    insertMissing: (values) => {
      insertMissingSettings(db, values)
    },
    logger
  })

  return { database, settings: createSqliteSettingsStore(db), close: () => database.close() }
}

function degradedSettings(legacyPath: string, logger: StorageLogger): SettingsStore {
  try {
    const read = readLegacySettingsFile(legacyPath)
    return createMemorySettingsStore(read.status === 'ok' ? read.values : {})
  } catch (error) {
    logger.warn('settings: no se pudo leer settings.json', errorSummary(error))
    return createMemorySettingsStore()
  }
}
