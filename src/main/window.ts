import { join } from 'node:path'
import { BrowserWindow } from 'electron'

export interface MainWindowOptions {
  /**
   * Fondo nativo de la ventana (`WINDOW_BACKGROUND` del tema y contraste
   * efectivos, ADR 0014 D5): es lo que se ve antes de que pinte el renderer.
   */
  backgroundColor: string
}

/** Crea la ventana principal con las opciones de seguridad de la ADR 0001. */
export function createMainWindow(
  appEntryUrl: string,
  isDev: boolean,
  options: MainWindowOptions
): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'Sona',
    // Icono de la ventana y de la barra de tareas (SONA-6). El ejecutable
    // empaquetado ya lleva `resources/icon.ico`; esto cubre `npm run dev`.
    icon: join(__dirname, '../../resources/icon.png'),
    // Se muestra en `ready-to-show`, con el fondo ya correcto (sin destello).
    show: false,
    backgroundColor: options.backgroundColor,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false
    }
  })

  window.once('ready-to-show', () => window.show())

  if (isDev) {
    // En desarrollo, los avisos y errores de la consola del renderer salen
    // también por la terminal de `npm run dev`.
    window.webContents.on('console-message', (event) => {
      if (event.level === 'warning' || event.level === 'error') {
        console.log(`[renderer:${event.level}] ${event.message}`)
      }
    })
  }

  void window.loadURL(appEntryUrl)
  return window
}
