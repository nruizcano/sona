/**
 * Ajustes de la app como clave/valor (la tabla `settings` de la ADR 0002).
 *
 * **Provisional:** la BD todavía no existe. Mientras tanto, los ajustes se
 * guardan en un JSON en `userData` detrás de esta interfaz. Cuando llegue la
 * tabla `settings` (ADR 0002/0009), se añade `createSqliteSettingsStore(db)`
 * con la misma interfaz y, en su primera migración, se copian los valores de
 * `settings.json` y se borra el fichero. Quien use `SettingsStore` no cambia.
 *
 * La interfaz es **síncrona** a propósito: el idioma se lee antes de
 * `app.whenReady()` para fijar `--lang` (ADR 0012 D3), y better-sqlite3 también
 * es síncrono.
 *
 * Los valores son texto (como la columna `value` de `settings`). Cada módulo
 * valida al leer lo suyo y usa su valor por defecto si no es válido. Los
 * secretos **no** van aquí (la API key irá cifrada con `safeStorage`).
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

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

/** Almacén en memoria (tests y reserva si no se puede usar el disco). */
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

/** Formato del fichero: versión por si cambia antes de pasar a SQLite. */
interface SettingsFile {
  version: 1
  values: Record<string, string>
}

function parseSettingsFile(text: string): Record<string, string> | null {
  const data: unknown = JSON.parse(text)
  if (typeof data !== 'object' || data === null) return null
  const { version, values } = data as Partial<SettingsFile>
  if (version !== 1 || typeof values !== 'object' || values === null) return null
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string') result[key] = value
  }
  return result
}

/**
 * Almacén en un fichero JSON (`userData/settings.json`). Lee el fichero una vez
 * al crearse y escribe el fichero entero en cada `set`, de forma atómica
 * (fichero temporal + `rename`).
 *
 * Si el fichero no existe, empieza vacío. Si está corrupto, avisa en el log (sin
 * su contenido), empieza vacío y lo sobrescribe en el siguiente `set`: solo
 * guarda preferencias con valor por defecto, nunca datos de la usuaria.
 */
export function createJsonFileSettingsStore(
  filePath: string,
  logger: SettingsLogger = console
): SettingsStore {
  let values: Record<string, string> = {}
  try {
    const parsed = parseSettingsFile(readFileSync(filePath, 'utf8'))
    if (parsed) {
      values = parsed
    } else {
      logger.warn(
        'settings: formato de settings.json no reconocido; se usan los valores por defecto'
      )
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn(
        'settings: no se pudo leer settings.json; se usan los valores por defecto',
        (error as NodeJS.ErrnoException).code ?? (error as Error).name
      )
    }
  }

  return {
    get: (key) => values[key],
    set: (entries) => {
      const next = { ...values, ...entries }
      const file: SettingsFile = { version: 1, values: next }
      const tmpPath = `${filePath}.tmp`
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(tmpPath, `${JSON.stringify(file, null, 2)}\n`, 'utf8')
      renameSync(tmpPath, filePath)
      // Solo se actualiza la memoria si el disco ha ido bien: "todas o ninguna".
      values = next
    }
  }
}
