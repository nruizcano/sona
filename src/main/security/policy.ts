/**
 * Reglas de seguridad puras (sin Electron), para poder testearlas.
 */

/**
 * Indica si `candidateUrl` pertenece a la propia app.
 *
 * - En desarrollo la app se sirve desde el servidor de Vite (http://localhost:…):
 *   se compara el origen.
 * - Empaquetada se carga desde `file://…/renderer/index.html`: el origen de
 *   `file:` es opaco, así que se compara la ruta exacta del `index.html`.
 */
export function isAppUrl(candidateUrl: string | undefined, appEntryUrl: string): boolean {
  if (!candidateUrl) return false
  let candidate: URL
  let entry: URL
  try {
    candidate = new URL(candidateUrl)
    entry = new URL(appEntryUrl)
  } catch {
    return false
  }

  if (entry.protocol === 'file:') {
    return (
      candidate.protocol === 'file:' &&
      candidate.host === entry.host &&
      normalizeFilePath(candidate.pathname) === normalizeFilePath(entry.pathname)
    )
  }

  if (entry.protocol === 'http:' || entry.protocol === 'https:') {
    return candidate.origin === entry.origin
  }

  return false
}

// En Windows la letra de unidad y las mayúsculas de la ruta no son significativas.
function normalizeFilePath(pathname: string): string {
  return decodeURIComponent(pathname).toLowerCase()
}

/**
 * Permisos de Chromium que la app concede: solo Web MIDI (ADR 0001 D1).
 * Cualquier otro permiso se deniega.
 *
 * Por qué también `midiSysex`: comprobado en Electron 45.6.1 (Chromium 156),
 * un `navigator.requestMIDIAccess()` sin SysEx llega al request handler como
 * `midiSysex` (desde Chrome 124 todo Web MIDI pasa por ese permiso) y los
 * detalles no indican si se pidió SysEx. Si se deniega, falla también el MIDI
 * normal. El renderer no debe pedir `{ sysex: true }` salvo que una ADR lo justifique.
 */
export const GRANTED_PERMISSIONS: ReadonlySet<string> = new Set(['midi', 'midiSysex'])

/** Decide si se concede un permiso pedido desde `requestingUrl`. */
export function isPermissionGranted(
  permission: string,
  requestingUrl: string | undefined,
  appEntryUrl: string
): boolean {
  return GRANTED_PERMISSIONS.has(permission) && isAppUrl(requestingUrl, appEntryUrl)
}

/** URLs que se pueden abrir en el navegador del sistema (enlaces externos). */
export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}
