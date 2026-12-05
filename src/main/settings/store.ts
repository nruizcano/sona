/**
 * Ajustes de la app como clave/valor (la tabla `settings` de la ADR 0002).
 *
 * Implementaciones:
 * - `createSqliteSettingsStore(db)` (`src/main/db/repositories/settings.ts`): la
 *   de la app. Hasta SONA-10 los ajustes iban en `userData/settings.json`; esos
 *   valores se copian una vez a la tabla al arrancar (`./legacyFile.ts`).
 * - `createMemorySettingsStore()`: tests y reserva si no se puede abrir la BD.
 *
 * La interfaz es **síncrona** a propósito: el idioma se lee antes de
 * `app.whenReady()` para fijar `--lang` (ADR 0012 D3), y better-sqlite3 también
 * es síncrono.
 *
 * Los valores son texto (como la columna `value` de `settings`). Cada módulo
 * valida al leer lo suyo y usa su valor por defecto si no es válido. Los
 * secretos **no** van aquí sin cifrar (la API key irá cifrada con `safeStorage`).
 */

export interface SettingsStore {
  /** Valor de una clave, o `undefined` si no está guardada. */
  get(key: string): string | undefined
  /** Guarda varias claves a la vez (todas o ninguna). */
  set(entries: Readonly<Record<string, string>>): void
}

/** Registro mínimo (por defecto, `console`). Nunca recibe los valores guardados. */
export interface SettingsLogger {
  warn: (message: string, ...extra: unknown[]) => void
}

/** Almacén en memoria (tests y reserva si no se puede usar la BD). */
export function createMemorySettingsStore(
  initial: Readonly<Record<string, string>> = {}
): SettingsStore {
  const values = new Map(Object.entries(initial))
  return {
    get: (key) => values.get(key),
    set: (entries) => {
      for (const [key, value] of Object.entries(entries)) values.set(key, value)
    }
  }
}
