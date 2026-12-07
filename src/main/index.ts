import { join } from 'node:path'
import {
  Menu,
  app,
  dialog,
  ipcMain,
  nativeTheme,
  session,
  shell,
  type BrowserWindow
} from 'electron'
import { createAppAi } from './ai/app'
import { createAnthropicKeyTester } from './ai/keyTester'
import { createNativeThemeController, type NativeThemeController } from './appearance/nativeTheme'
import { readStartupAppearance } from './appearance/preferences'
import { createAppearanceService } from './appearance/service'
import { runStorageRecovery } from './db/failureDialog'
import { createSongsRepository } from './db/repositories/songs'
import { startStorage, type StorageRuntime } from './db/startup'
import { createIpcHandlers, registerIpcHandlers } from './ipc'
import { createEmitter } from './ipc/emit'
import { startI18n } from './i18n/startup'
import { APP_ENTRY_URL } from './security/appProtocol'
import {
  installAppProtocol,
  installNavigationGuards,
  installPermissionHandlers,
  registerAppScheme
} from './security/install'
import { isAppUrl } from './security/policy'
import { createAppSecretStore } from './secrets/app'
import { createSwitchableSettingsStore } from './settings/store'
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

  // Base de datos (ADR 0009 D5, ADR 0013 D3), antes de `ready` y antes del
  // idioma: abre userData/sona.db, hace una copia si hay migraciones pendientes,
  // las aplica (el build las copia a out/main/migrations) y copia una vez el
  // antiguo settings.json a la tabla `settings`. Solo la abre la instancia
  // principal (bloqueo de instancia única). Si falla, no se abre la ventana:
  // se muestra el diálogo de la ADR 0013 D5 al llegar a `ready`.
  const userDataDir = app.getPath('userData')
  const openStorage = ({ restored = false, startEmpty = false } = {}): StorageRuntime =>
    startStorage({
      userDataDir,
      migrationsFolder: join(__dirname, 'migrations'),
      appVersion: app.getVersion(),
      restored,
      startEmpty
    })
  let storage = openStorage()
  app.on('will-quit', () => {
    storage.close()
  })

  // Si la BD falla, el idioma sale de ajustes en memoria (settings.json si
  // existe); si luego se recupera, el mismo almacén pasa a usar SQLite (D7).
  const settingsStore = createSwitchableSettingsStore(storage.settings)

  // Idioma (ADR 0012 D3), antes de `ready`: lee la preferencia de `settings`,
  // calcula el idioma efectivo, fija `--lang` de Chromium e inicializa i18next.
  const i18n = startI18n({
    store: settingsStore,
    getSystemLanguages: () => app.getPreferredSystemLanguages(),
    setChromiumLanguage: (locale) => app.commandLine.appendSwitch('lang', locale)
  })

  // Apariencia (ADR 0014 D5 y D6). Cada cambio guardado se aplica al tema
  // nativo y al fondo de la ventana, y se avisa al renderer.
  let themeController: NativeThemeController | null = null
  const emit = createEmitter(() => mainWindow?.webContents, { validatePayload: isDev })
  const appearance = createAppearanceService({
    store: settingsStore,
    onChange: (settings) => {
      themeController?.apply(settings)
      emit('appearance:settingsChanged', settings)
    }
  })

  // Secretos cifrados (ADR 0001 D6, ADR 0016 D3) sobre el mismo almacén de
  // ajustes: si la BD se recupera, pasan a SQLite con él. `safeStorage` solo
  // se usa desde los handlers, ya tras `ready`.
  const secrets = createAppSecretStore(settingsStore)

  void app.whenReady().then(() => {
    app.setAppUserModelId(APP_USER_MODEL_ID)

    // Sin BD no hay ventana ni IPC (ADR 0013 D6): diálogo hasta que se
    // resuelve o se sale.
    if (storage.status === 'failed') {
      const outcome = runStorageRecovery({
        failure: storage.failure,
        userDataDir,
        locale: i18n.service.getEffectiveLocale(),
        t: i18n.i18n.t,
        showMessageBox: (options) => dialog.showMessageBoxSync(options),
        openDataFolder: () => {
          void shell.openPath(userDataDir)
        },
        retry: (options) => openStorage(options)
      })
      if (outcome.status === 'quit') {
        app.quit()
        return
      }
      storage = outcome.storage
      // El idioma de esta sesión no cambia (`--lang` ya está fijado); la
      // preferencia guardada en la BD se aplica en el siguiente arranque.
      settingsStore.use(storage.settings)
    }
    // Empaquetada, sin menú (ni recarga ni DevTools por atajo).
    if (!isDev) Menu.setApplicationMenu(null)

    // `out/renderer` (dentro de app.asar cuando está empaquetada).
    if (appEntryUrl === APP_ENTRY_URL) installAppProtocol(join(__dirname, '../renderer'))
    installPermissionHandlers(session.defaultSession, appEntryUrl)

    // IA (ADR 0006): tipo de cambio, servicio del gasto y pasarela, sobre la BD
    // ya recuperada. Cada cambio del gasto (llamada a Claude o ajustes) se
    // avisa al renderer con `ai:spendChanged`.
    const ai = createAppAi({
      db: storage.database.db,
      store: settingsStore,
      secrets,
      getLocale: () => i18n.service.getEffectiveLocale(),
      appVersion: app.getVersion()
    })
    ai.spend.onSpendChanged((spend) => {
      emit('ai:spendChanged', spend)
    })

    registerIpcHandlers(
      ipcMain,
      createIpcHandlers({
        app: { getVersion: () => app.getVersion() },
        i18n: { service: i18n.service },
        appearance: { service: appearance },
        ai: { secrets, testKey: createAnthropicKeyTester() },
        aiSpend: { spend: ai.spend },
        songs: { repository: createSongsRepository(storage.database.db) }
      }),
      (frame) => isAppUrl(frame?.url, appEntryUrl),
      // Validar la salida de los handlers solo fuera de la app empaquetada.
      { validateOutput: isDev }
    )

    // Antes de crear la ventana: `themeSource` y el fondo del tema efectivo,
    // para que no haya destello al arrancar (D5). Se lee aquí (y no antes de
    // `ready`) para usar la BD ya recuperada si falló al abrirla.
    themeController = createNativeThemeController(
      { nativeTheme, getWindows: () => (mainWindow ? [mainWindow] : []) },
      readStartupAppearance(settingsStore)
    )

    mainWindow = createMainWindow(appEntryUrl, isDev, {
      backgroundColor: themeController.backgroundColor()
    })
    mainWindow.on('closed', () => {
      mainWindow = null
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
