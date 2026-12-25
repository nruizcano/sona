/**
 * Carpeta de datos de Sona (SONA-57).
 *
 * La app instalada usa la de Electron por defecto (`%APPDATA%\Sona`). Sin
 * empaquetar (`npm run dev` y `npm run preview`) se usa otra, para que una
 * versión a medias no toque la librería real: una migración nueva dejaría la
 * base de datos en una versión que la app instalada no puede abrir.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** Carpeta de datos sin empaquetar, dentro de `%APPDATA%`. */
export const DEV_USER_DATA_DIR_NAME = 'Sona (desarrollo)'

/** Lo que se usa de `app` de Electron. */
export interface UserDataApp {
  isPackaged: boolean
  getPath: (name: 'appData') => string
  setPath: (name: 'userData', path: string) => void
}

/**
 * Elige la carpeta de datos. Tiene que llamarse antes de
 * `requestSingleInstanceLock()` (el bloqueo depende de `userData`, y así las
 * dos se pueden abrir a la vez) y antes de abrir la base de datos.
 */
export function configureUserData(app: UserDataApp): void {
  if (app.isPackaged) return
  const dir = join(app.getPath('appData'), DEV_USER_DATA_DIR_NAME)
  // La base de datos se abre antes de `ready`, cuando Electron aún no ha
  // creado la carpeta.
  mkdirSync(dir, { recursive: true })
  app.setPath('userData', dir)
}
