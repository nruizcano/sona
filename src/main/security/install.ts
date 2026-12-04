import { app, shell, type Session } from 'electron'
import { isAppUrl, isPermissionGranted, isSafeExternalUrl } from './policy'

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
