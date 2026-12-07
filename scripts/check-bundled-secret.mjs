// Comprobación de la clave incluida en el build (ADR 0016 D5): tras
// `electron-vite build`, busca el valor de `MAIN_VITE_GETSONGBPM_API_KEY` en todos
// los ficheros de `out/renderer` y `out/preload`, y falla si aparece (la clave
// solo puede estar en `out/main`).
//
// - La variable se lee igual que la lee electron-vite: del entorno del proceso y
//   de los `.env*` de la raíz (`.env.local` incluido) con el modo del build
//   (`production` por defecto; otro con `--mode <modo>`).
// - Sin variable (o vacía), no hace nada y termina bien (forks, CI de las PR).
// - Nunca imprime la clave: solo las rutas de los ficheros donde aparece.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadEnv } from 'vite'

export const SECRET_ENV_VAR = 'MAIN_VITE_GETSONGBPM_API_KEY'
/** Carpetas que no pueden contener la clave. */
export const FORBIDDEN_DIRS = ['out/renderer', 'out/preload']
/** Única carpeta donde puede estar. */
export const ALLOWED_DIR = 'out/main'

/**
 * Todos los ficheros de una carpeta, recursivamente.
 * @param {string} dir
 * @returns {string[]}
 */
function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/**
 * Ficheros de `dirs` que contienen `secret` (comparación de bytes, así que
 * también vale para ficheros binarios).
 * @param {string} secret
 * @param {string[]} dirs
 * @returns {string[]}
 */
export function findSecretInDirs(secret, dirs) {
  const needle = Buffer.from(secret, 'utf8')
  return dirs.flatMap((dir) => listFiles(dir).filter((file) => readFileSync(file).includes(needle)))
}

/**
 * Valor de la variable como lo vería electron-vite, sin espacios a los lados
 * (como en `src/main/secrets/bundled.ts`). `undefined` si no hay.
 * @param {{ root: string, mode: string }} options
 * @returns {string | undefined}
 */
export function readBundledSecret({ root, mode }) {
  const value = loadEnv(mode, root, 'MAIN_VITE_')[SECRET_ENV_VAR]?.trim()
  return value ? value : undefined
}

/**
 * Hace la comprobación. Devuelve el código de salida; los mensajes nunca
 * incluyen el valor.
 * @param {{ root: string, mode?: string, log?: (message: string) => void, error?: (message: string) => void }} options
 * @returns {number}
 */
export function checkBundledSecret({
  root,
  mode = 'production',
  log = console.log,
  error = console.error
}) {
  const secret = readBundledSecret({ root, mode })
  if (secret === undefined) {
    log(`[check:secret] ${SECRET_ENV_VAR} no está definida: no hay clave que comprobar.`)
    return 0
  }

  const forbidden = FORBIDDEN_DIRS.map((dir) => resolve(root, dir))
  const missing = forbidden.filter((dir) => !existsSync(dir))
  if (missing.length > 0) {
    error(
      `[check:secret] Falta ${missing.map((dir) => relative(root, dir)).join(', ')}: ejecuta antes npm run build.`
    )
    return 1
  }

  const leaks = findSecretInDirs(secret, forbidden)
  if (leaks.length > 0) {
    error('[check:secret] La clave de GetSongBPM aparece fuera de out/main (ADR 0016 D5):')
    for (const file of leaks) error(`  - ${relative(root, file)}`)
    return 1
  }

  const main = resolve(root, ALLOWED_DIR)
  const inMain = existsSync(main) && findSecretInDirs(secret, [main]).length > 0
  log(
    `[check:secret] OK: la clave no aparece en ${FORBIDDEN_DIRS.join(' ni en ')}` +
      (inMain ? ' (está en out/main).' : ' (tampoco en out/main: ningún código la usa todavía).')
  )
  return 0
}

/** @param {string[]} args */
function parseMode(args) {
  const index = args.indexOf('--mode')
  return index === -1 ? undefined : args[index + 1]
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(import.meta.dirname, '..')
  process.exit(checkBundledSecret({ root, mode: parseMode(process.argv.slice(2)) }))
}
