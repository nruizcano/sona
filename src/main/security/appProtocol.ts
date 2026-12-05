/**
 * Protocolo propio `app://sona/` para cargar la app fuera de desarrollo
 * (ADR 0010 D1 y D2). Lógica pura (sin Electron), para poder testearla.
 *
 * Por qué no `file://`: con `file://` el renderer puede leer cualquier fichero
 * del disco con `fetch`/XHR aunque la CSP diga `connect-src 'self'` (probado en
 * la ADR 0010). Con `app://` solo se sirve lo que hay bajo `out/renderer`.
 */
import path from 'node:path'

export const APP_SCHEME = 'app'
export const APP_HOST = 'sona'
/** URL de entrada de la app empaquetada y de `npm run preview`. */
export const APP_ENTRY_URL = `${APP_SCHEME}://${APP_HOST}/index.html`

/**
 * Prefijo reservado para la F2 (audio de la usuaria por id, ADR 0007). Hasta
 * entonces devuelve 404. Nunca se aceptarán rutas del disco en la URL, solo
 * ids que `main` resuelva con la BD.
 */
export const MEDIA_PREFIX = '/_media/'

export type AppAssetResolution =
  { ok: true; filePath: string } | { ok: false; status: 400 | 403 | 404 | 405 }

/**
 * Traduce una petición a `app://sona/…` a un fichero dentro de `rootDir`.
 *
 * 1. Solo `GET` (si no, 405).
 * 2. El host debe ser `sona` (si no, 404).
 * 3. `/` → `/index.html`.
 * 4. Se decodifica la ruta; si está mal codificada o contiene `\0`, 400.
 * 5. Si la ruta resuelta queda fuera de `rootDir`, 403 (cubre `..`, `%2e%2e`,
 *    `..\` y `%5c`).
 * 6. `/_media/…` está reservado: 404.
 *
 * No comprueba si el fichero existe: eso lo hace el handler (404).
 * Sin *fallback* de SPA: el front usa enrutado por *hash* o en memoria.
 */
export function resolveAppAssetPath(
  requestUrl: string,
  rootDir: string,
  method: string
): AppAssetResolution {
  if (method.toUpperCase() !== 'GET') return { ok: false, status: 405 }

  let url: URL
  try {
    url = new URL(requestUrl)
  } catch {
    return { ok: false, status: 400 }
  }
  // Se compara protocolo y host, no `origin` (en Node vale 'null' para esquemas propios).
  if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST) return { ok: false, status: 404 }

  const pathname = url.pathname === '/' || url.pathname === '' ? '/index.html' : url.pathname

  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return { ok: false, status: 400 }
  }
  if (decoded.includes('\0')) return { ok: false, status: 400 }

  const root = path.resolve(rootDir)
  const resolved = path.resolve(root, `.${decoded}`)
  const rel = path.relative(root, resolved)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return { ok: false, status: 403 }

  // Comparación sin distinguir mayúsculas: en Windows `_MEDIA` es la misma carpeta.
  const relUrlPath = `/${rel.split(path.sep).join('/')}`.toLowerCase()
  if (relUrlPath.startsWith(MEDIA_PREFIX) || relUrlPath === MEDIA_PREFIX.slice(0, -1)) {
    return { ok: false, status: 404 }
  }

  return { ok: true, filePath: resolved }
}
