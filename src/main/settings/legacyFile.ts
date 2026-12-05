/**
 * Migración única de `userData/settings.json` (donde se guardaban los ajustes
 * antes de la BD, hasta SONA-10) a la tabla `settings`.
 *
 * Reglas para no perder datos:
 * 1. Se copian los valores a la BD **sin pisar** las claves que ya existan (si la
 *    migración se repite, lo de la BD es más reciente).
 * 2. Solo si la copia ha ido bien se borra el fichero. Si el borrado falla, se
 *    reintenta en el siguiente arranque (inofensivo por la regla 1).
 * 3. Si la copia falla, el fichero se queda como está y se reintenta en el
 *    siguiente arranque.
 * 4. Un fichero que no se puede interpretar no se borra: se renombra a
 *    `settings.json.invalid` para no reintentarlo en cada arranque.
 *
 * El registro nunca recibe los valores (solo códigos de error).
 */
import { readFileSync, renameSync, unlinkSync } from 'node:fs'
import type { SettingsLogger } from './store'

/** Formato del fichero antiguo (`createJsonFileSettingsStore`, ya retirado). */
interface LegacySettingsFile {
  version: 1
  values: Record<string, string>
}

export type LegacySettingsRead =
  { status: 'missing' } | { status: 'invalid' } | { status: 'ok'; values: Record<string, string> }

function parseLegacySettings(text: string): Record<string, string> | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { version, values } = data as Partial<LegacySettingsFile>
  if (version !== 1 || typeof values !== 'object' || values === null) return null
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string') result[key] = value
  }
  return result
}

function errorCode(error: unknown): string {
  return (error as NodeJS.ErrnoException).code ?? (error as Error).name
}

/** Lee el fichero antiguo. Lanza solo si no se puede leer por otro motivo que no exista. */
export function readLegacySettingsFile(filePath: string): LegacySettingsRead {
  let text: string
  try {
    text = readFileSync(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'missing' }
    throw error
  }
  const values = parseLegacySettings(text)
  return values ? { status: 'ok', values } : { status: 'invalid' }
}

export interface MigrateLegacySettingsOptions {
  filePath: string
  /** Copia en la BD las claves que falten (no pisa las que hay). */
  insertMissing: (values: Readonly<Record<string, string>>) => void
  logger?: SettingsLogger
}

export type LegacySettingsMigration =
  | 'none' // no había fichero
  | 'migrated' // copiado y borrado
  | 'copied' // copiado, pero no se pudo borrar (se reintenta)
  | 'invalid' // no se pudo interpretar; renombrado a .invalid
  | 'failed' // no se pudo leer o copiar; el fichero sigue ahí

/** Migra `settings.json` a la BD. Nunca lanza: el arranque no falla por esto. */
export function migrateLegacySettingsFile({
  filePath,
  insertMissing,
  logger = console
}: MigrateLegacySettingsOptions): LegacySettingsMigration {
  let read: LegacySettingsRead
  try {
    read = readLegacySettingsFile(filePath)
  } catch (error) {
    logger.warn('settings: no se pudo leer settings.json para migrarlo', errorCode(error))
    return 'failed'
  }

  if (read.status === 'missing') return 'none'

  if (read.status === 'invalid') {
    logger.warn('settings: settings.json no tiene un formato reconocido; se aparta sin migrarlo')
    try {
      renameSync(filePath, `${filePath}.invalid`)
    } catch (error) {
      logger.warn('settings: no se pudo apartar settings.json', errorCode(error))
    }
    return 'invalid'
  }

  try {
    insertMissing(read.values)
  } catch (error) {
    logger.warn('settings: no se pudo copiar settings.json a la base de datos', errorCode(error))
    return 'failed'
  }

  try {
    unlinkSync(filePath)
  } catch (error) {
    logger.warn('settings: settings.json copiado, pero no se pudo borrar', errorCode(error))
    return 'copied'
  }
  return 'migrated'
}
