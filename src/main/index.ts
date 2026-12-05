import { join } from 'node:path'
import { Menu, app, ipcMain, session, type BrowserWindow } from 'electron'
import { startStorage } from './db/startup'
import { createIpcHandlers, registerIpcHandlers } from './ipc'
import { startI18n } from './i18n/startup'
import { APP_ENTRY_URL } from './security/appProtocol'
import {
  installAppProtocol,
  installNavigationGuards,
  installPermissionHandlers,
  registerAppScheme
} from './security/install'
import { isAppUrl } from './security/policy'
import { createMainWindow } from './window'

const APP_USER_MODEL_ID = 'com.sona.app'

const isDev = !app.isPackaged

/**
 * URL de entrada del renderer: el servidor de Vite en desarrollo
 * (`ELECTRON_RENDERER_URL`, lo define electron-vite) o `app://sona/index.html`
 * (empaquetada y en `npm run preview`, ADR 0010).
 */
function resolveAppEntryUrl(): string {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devServerUrl) return devServerUrl
  return APP_ENTRY_URL
}

// El esquema `app` tiene que registrarse antes de `ready`.
registerAppScheme()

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

  // Base de datos (ADR 0009 D5), antes de `ready` y antes del idioma: abre
  // userData/sona.db, aplica las migraciones (el build las copia a
  // out/main/migrations) y copia una vez el antiguo settings.json a la tabla
  // `settings`. Solo la abre la instancia principal (bloqueo de instancia única).
  const storage = startStorage({
    userDataDir: app.getPath('userData'),
    migrationsFolder: join(__dirname, 'migrations')
  })
  app.on('will-quit', () => {
    storage.close()
  })

  // Idioma (ADR 0012 D3), antes de `ready`: lee la preferencia de `settings`,
  // calcula el idioma efectivo, fija `--lang` de Chromium e inicializa i18next.
  const i18n = startI18n({
    store: storage.settings,
    getSystemLanguages: () => app.getPreferredSystemLanguages(),
    setChromiumLanguage: (locale) => app.commandLine.appendSwitch('lang', locale)
  })

  void app.whenReady().then(() => {
    app.setAppUserModelId(APP_USER_MODEL_ID)
    // Empaquetada, sin menú (ni recarga ni DevTools por atajo).
    if (!isDev) Menu.setApplicationMenu(null)

    // `out/renderer` (dentro de app.asar cuando está empaquetada).
    if (appEntryUrl === APP_ENTRY_URL) installAppProtocol(join(__dirname, '../renderer'))
    installPermissionHandlers(session.defaultSession, appEntryUrl)
    registerIpcHandlers(
      ipcMain,
      createIpcHandlers({
        app: { getVersion: () => app.getVersion() },
        i18n: { service: i18n.service }
      }),
      (frame) => isAppUrl(frame?.url, appEntryUrl),
      // Validar la salida de los handlers solo fuera de la app empaquetada.
      { validateOutput: isDev }
    )

    mainWindow = createMainWindow(appEntryUrl, isDev)
    mainWindow.on('closed', () => {
      mainWindow = null
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
