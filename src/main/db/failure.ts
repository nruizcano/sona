/**
 * Clasificación de los fallos del arranque de la BD (ADR 0013 D4). De aquí sale
 * qué diálogo ve la usuaria (`failureDialog.ts`) y qué se registra.
 *
 * Nunca se guardan rutas (llevan el nombre de usuario de Windows) ni datos.
 */

export type StorageFailureKind =
  | 'locked' // otro programa tiene la BD bloqueada
  | 'inaccessible' // permisos, carpeta inexistente, fichero de solo lectura, antivirus
  | 'disk-full'
  | 'corrupt' // no es una BD SQLite o está dañada
  | 'missing' // falta sona.db pero hubo una antes: no se crea una vacía sin preguntar
  | 'newer-version' // BD de una versión más nueva de Sona
  | 'backup-failed' // no se pudo hacer la copia: no se ha migrado
  | 'migration-failed' // la migración falló y se deshizo
  | 'unknown'

export interface StorageFailure {
  kind: StorageFailureKind
  /** Código técnico para el detalle del diálogo: SQLITE_BUSY, ENOSPC, FOREIGN_KEY_CHECK… Nunca rutas ni datos. */
  code: string
  /** Solo en 'disk-full': MB necesarios. */
  requiredMb?: number
  /** Solo en 'migration-failed': tag de la migración que falló. */
  migrationTag?: string
}

/** Fase del arranque en la que ocurrió el error. */
export type StoragePhase = 'open' | 'check' | 'backup' | 'migrate'

/**
 * Error que ya sabe qué fallo es (comprobaciones propias: espacio libre,
 * `quick_check`, BD más nueva, BD que falta, FK desactivadas). `classifyStorageError` lo devuelve tal cual.
 */
export class StorageFailureError extends Error {
  override readonly name = 'StorageFailureError'
  readonly failure: StorageFailure

  constructor(failure: StorageFailure, message: string = failure.kind) {
    super(message)
    this.failure = failure
  }
}

/** Códigos especiales (no son de SQLite ni de Node). */
export const FAILURE_CODES = {
  diskSpace: 'DISK_SPACE',
  quickCheck: 'QUICK_CHECK',
  newerVersion: 'NEWER_VERSION',
  /** Falta `sona.db` y hay rastro de que existió (marcador, copias, `damaged/` o `previous/`). */
  databaseMissing: 'DATABASE_MISSING',
  /** La conexión no tiene las claves foráneas activas (ni tras reabrirla). */
  foreignKeysOff: 'FOREIGN_KEYS_OFF',
  unknown: 'UNKNOWN'
} as const

const KIND_BY_PREFIX: readonly [prefix: string, kind: StorageFailureKind][] = [
  ['SQLITE_BUSY', 'locked'],
  ['SQLITE_LOCKED', 'locked'],
  ['EBUSY', 'locked'],
  ['SQLITE_CANTOPEN', 'inaccessible'],
  ['SQLITE_READONLY', 'inaccessible'],
  ['SQLITE_PERM', 'inaccessible'],
  ['SQLITE_AUTH', 'inaccessible'],
  ['SQLITE_IOERR', 'inaccessible'],
  ['EACCES', 'inaccessible'],
  ['EPERM', 'inaccessible'],
  ['SQLITE_FULL', 'disk-full'],
  ['ENOSPC', 'disk-full'],
  ['SQLITE_NOTADB', 'corrupt'],
  ['SQLITE_CORRUPT', 'corrupt']
]

function codeOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null | undefined)?.code
  return typeof code === 'string' && code !== '' ? code : undefined
}

/** El código del error o, si no tiene, el de su `cause` (errores envueltos). */
function findCode(error: unknown): string | undefined {
  let current: unknown = error
  for (let depth = 0; depth < 5 && current; depth++) {
    const code = codeOf(current)
    if (code && code !== FAILURE_CODES.unknown) return code
    current = (current as { cause?: unknown }).cause
  }
  return undefined
}

function kindForCode(code: string): StorageFailureKind | undefined {
  return KIND_BY_PREFIX.find(([prefix]) => code.startsWith(prefix))?.[1]
}

function migrationTagOf(error: unknown): string | undefined {
  const tag = (error as { migrationTag?: unknown } | null | undefined)?.migrationTag
  return typeof tag === 'string' ? tag : undefined
}

/** Clasifica un error del arranque de la BD según la tabla de la ADR 0013 D4. */
export function classifyStorageError(error: unknown, phase: StoragePhase): StorageFailure {
  if (error instanceof StorageFailureError) return { ...error.failure }

  const code = findCode(error)
  const byCode = code ? kindForCode(code) : undefined
  const kind: StorageFailureKind =
    byCode ??
    (phase === 'backup' ? 'backup-failed' : phase === 'migrate' ? 'migration-failed' : 'unknown')

  const failure: StorageFailure = {
    kind,
    code: code ?? (error instanceof Error ? error.name : FAILURE_CODES.unknown)
  }
  if (kind === 'migration-failed') {
    const tag = migrationTagOf(error)
    if (tag) failure.migrationTag = tag
  }
  return failure
}

/** Ruta de Windows (`C:\…`, `\\servidor\…`) o de Unix con varias carpetas. */
const PATH_LIKE = /(?:[A-Za-z]:[\\/]|\\\\)[^'"\n]*|(?:\/[^\s/'"]+){2,}/g

/**
 * Mensaje del error apto para el registro: sin rutas. Los errores de `fs` de
 * Node llevan la ruta en el mensaje, así que de ellos solo se guarda la
 * llamada (`open`, `rename`…).
 */
export function safeErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return ''
  const syscall = (error as NodeJS.ErrnoException).syscall
  if (syscall || (error as NodeJS.ErrnoException).path) return syscall ?? ''
  return error.message.replace(PATH_LIKE, '<ruta>')
}
