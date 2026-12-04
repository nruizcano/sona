import { join } from 'node:path'
import { BrowserWindow } from 'electron'

/** Crea la ventana principal con las opciones de seguridad de la ADR 0001. */
export function createMainWindow(appEntryUrl: string, isDev: boolean): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'Sona',
    show: false,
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
