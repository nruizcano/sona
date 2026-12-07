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
 * secretos **no** van aquí sin cifrar: los guarda cifrados con `safeStorage`
 * el módulo `src/main/secrets/`.
 */

export interface SettingsStore {
  /** Valor de una clave, o `undefined` si no está guardada. */
  get(key: string): string | undefined
  /** Guarda varias claves a la vez (todas o ninguna). */
  set(entries: Readonly<Record<string, string>>): void
  /** Borra las claves indicadas (las que no existen se ignoran). */
  remove(keys: readonly string[]): void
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
    },
    remove: (keys) => {
      for (const key of keys) values.delete(key)
    }
  }
}

/** Almacén que delega en otro y se puede cambiar en caliente (ADR 0013 D7). */
export interface SwitchableSettingsStore extends SettingsStore {
  /** Pasa a usar `next` (p. ej. el de SQLite tras recuperar la BD en el diálogo de fallo). */
  use(next: SettingsStore): void
}

/**
 * Si la BD falla al arrancar, el idioma se calcula con ajustes en memoria. Si
 * luego se recupera (Reintentar, Restaurar…), el servicio de idioma debe pasar
 * a leer y guardar en SQLite sin volver a crearse (el `--lang` de Chromium ya
 * no se puede cambiar).
 */
export function createSwitchableSettingsStore(initial: SettingsStore): SwitchableSettingsStore {
  let current = initial
  return {
    get: (key) => current.get(key),
    set: (entries) => {
      current.set(entries)
    },
    remove: (keys) => {
      current.remove(keys)
    },
    use: (next) => {
      current = next
    }
  }
}
