import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Menu, app, session, type BrowserWindow } from 'electron'
import { registerIpcHandlers } from './ipc'
import { installNavigationGuards, installPermissionHandlers } from './security/install'
import { createMainWindow } from './window'

const APP_USER_MODEL_ID = 'com.sona.app'

const isDev = !app.isPackaged

/**
 * URL de entrada del renderer: el servidor de Vite en desarrollo
 * (`ELECTRON_RENDERER_URL`, lo define electron-vite) o el `index.html` compilado.
 */
function resolveAppEntryUrl(): string {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devServerUrl) return devServerUrl
  return pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

// Una sola instancia: la segunda enfoca la ventana existente.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  const appEntryUrl = resolveAppEntryUrl()
  let mainWindow: BrowserWindow | null = null

  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  installNavigationGuards(appEntryUrl)

  void app.whenReady().then(() => {
    app.setAppUserModelId(APP_USER_MODEL_ID)
    // Empaquetada, sin menú (ni recarga ni DevTools por atajo).
    if (!isDev) Menu.setApplicationMenu(null)

    installPermissionHandlers(session.defaultSession, appEntryUrl)
    registerIpcHandlers(appEntryUrl)

    mainWindow = createMainWindow(appEntryUrl, isDev)
    mainWindow.on('closed', () => {
      mainWindow = null
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
