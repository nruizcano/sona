/**
 * Reglas de seguridad puras (sin Electron), para poder testearlas.
 */

/**
 * Indica si `candidateUrl` pertenece a la propia app.
 *
 * - En desarrollo la app se sirve desde el servidor de Vite (http://localhost:…):
 *   se compara el origen.
 * - Empaquetada (y en `npm run preview`) se carga desde `app://sona/` (ADR 0010):
 *   se comparan protocolo y host. No se usa `origin`, que en Node vale `'null'`
 *   para los esquemas propios.
 * - Ninguna URL `file://` se considera de la app: ni para navegar, ni para
 *   conceder permisos, ni como remitente IPC.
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

  if (entry.protocol === 'app:') {
    return candidate.protocol === 'app:' && candidate.host === entry.host
  }

  if (entry.protocol === 'http:' || entry.protocol === 'https:') {
    return candidate.origin === entry.origin
  }

  return false
}

/**
 * Permisos de Chromium que la app concede: solo Web MIDI (ADR 0001 D1).
 * Cualquier otro permiso se deniega.
 *
 * Por qué también `midiSysex` (ADR 0010 D7, comprobado en Electron 45.6.1 /
 * Chromium 156): `navigator.requestMIDIAccess()` y `requestMIDIAccess({ sysex: true })`
 * llegan **igual** al request handler, como `midiSysex` y con los mismos
 * detalles (solo `isMainFrame` y `requestingUrl`), así que `main` no puede
 * distinguirlos. Si se deniega `midiSysex`, falla también el MIDI normal.
 *
 * Por eso se conceden solo a la URL de la app y la protección frente a SysEx
 * está en el renderer: un único módulo de acceso que pide MIDI sin argumentos y
 * rechaza un acceso con `sysexEnabled`, más reglas de ESLint y un test (tarea de
 * `front`). Sin `{ sysex: true }`, el navegador desactiva el envío de SysEx.
 * La F2 añadirá `media` (solo audio) según la ADR 0007.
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
