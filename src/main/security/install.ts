import { stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { app, net, protocol, shell, type Session } from 'electron'
import { APP_SCHEME, resolveAppAssetPath } from './appProtocol'
import { isAppUrl, isPermissionGranted, isSafeExternalUrl } from './policy'

/**
 * Registra el esquema `app` como privilegiado (ADR 0010 D1). Hay que llamarlo
 * **antes** de `app.whenReady()`.
 *
 * - `standard`: URLs relativas y almacenamiento con origen propio (`app://sona`).
 * - `secure`: contexto seguro (Web MIDI, AudioWorklet, getUserMedia).
 * - `supportFetchAPI`: `fetch` de las muestras de piano (Tone.js).
 * - `codeCache`: caché de código V8 para los scripts de la app.
 * - `stream`: `<audio>`/`<video>` con respuestas en streaming (F2).
 * - **No** se activan `bypassCSP`, `allowServiceWorkers` ni `corsEnabled`.
 */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        codeCache: true,
        stream: true
      }
    }
  ])
}

/**
 * Sirve `app://sona/…` desde `rootDir` (`out/renderer`, dentro de `app.asar`
 * empaquetada) en la sesión por defecto (ADR 0010 D2). Se llama en `whenReady`,
 * antes de crear la ventana. La comprobación de rutas está en `appProtocol.ts`.
 */
export function installAppProtocol(rootDir: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const resolution = resolveAppAssetPath(request.url, rootDir, request.method)
    if (!resolution.ok) return new Response(null, { status: resolution.status })
    try {
      // El fs de Electron entiende las rutas dentro de app.asar.
      const info = await stat(resolution.filePath)
      if (!info.isFile()) return new Response(null, { status: 404 })
      return await net.fetch(pathToFileURL(resolution.filePath).href)
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

/**
 * Concede solo Web MIDI (`midi`/`midiSysex`, ver `GRANTED_PERMISSIONS`) a la
 * propia app y deniega el resto de permisos (ADR 0001 D1). Se instala en la
 * sesión por defecto antes de crear ventanas.
 */
export function installPermissionHandlers(session: Session, appEntryUrl: string): void {
  session.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestingUrl = details.requestingUrl || webContents.getURL()
    callback(isPermissionGranted(permission, requestingUrl, appEntryUrl))
  })

  session.setPermissionCheckHandler((webContents, permission, _requestingOrigin, details) => {
    const requestingUrl = details.requestingUrl ?? webContents?.getURL()
    return isPermissionGranted(permission, requestingUrl, appEntryUrl)
  })
}

/**
 * Bloquea la navegación fuera de la app, las ventanas nuevas y los `<webview>`
 * en todos los webContents. Los enlaces https se abren en el navegador del sistema.
 */
export function installNavigationGuards(appEntryUrl: string): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-navigate', (event, url) => {
      if (!isAppUrl(url, appEntryUrl)) event.preventDefault()
    })

    contents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })

    contents.setWindowOpenHandler(({ url }) => {
      if (isSafeExternalUrl(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
  })
}
