/**
 * `SettingsStore` sobre la tabla `settings` (ADR 0002, ADR 0012 D2). Misma
 * interfaz que el almacén en memoria: quien lo usa (idioma, gasto de IA…) no
 * sabe dónde se guarda.
 *
 * Lee de la BD en cada `get` (better-sqlite3 es síncrono y la consulta por
 * clave primaria es inmediata): no hay caché que pueda quedarse desfasada.
 */
import { eq, inArray, sql } from 'drizzle-orm'
import type { SettingsStore } from '../../settings/store'
import type { SonaDatabase } from '../client'
import { settings } from '../schema'

export function createSqliteSettingsStore(db: SonaDatabase): SettingsStore {
  const selectValue = db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, sql.placeholder('key')))
    .prepare()

  return {
    get: (key) => selectValue.get({ key })?.value,
    set: (entries) => {
      const rows = Object.entries(entries).map(([key, value]) => ({ key, value }))
      if (rows.length === 0) return
      // Una sola sentencia: todas las claves o ninguna.
      db.insert(settings)
        .values(rows)
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: sql`excluded.value`, updatedAt: new Date().toISOString() }
        })
        .run()
    },
    remove: (keys) => {
      if (keys.length === 0) return
      db.delete(settings)
        .where(inArray(settings.key, [...keys]))
        .run()
    }
  }
}

/**
 * Copia claves en la tabla **sin pisar** las que ya existen. Se usa para migrar
 * `settings.json` (ver `settings/legacyFile.ts`): si la copia se repite, gana lo
 * que ya hay en la BD, que es lo más reciente.
 */
export function insertMissingSettings(
  db: SonaDatabase,
  entries: Readonly<Record<string, string>>
): number {
  const rows = Object.entries(entries).map(([key, value]) => ({ key, value }))
  if (rows.length === 0) return 0
  return db.insert(settings).values(rows).onConflictDoNothing().run().changes
}
