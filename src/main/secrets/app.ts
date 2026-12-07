/**
 * Almacén de secretos de la app (ADR 0001 D6, ADR 0016 D3): `safeStorage` de
 * Electron, variables de entorno solo sin empaquetar y la clave de GetSongBPM
 * incluida en el build. Lo llamará `src/main/index.ts` cuando haya un
 * consumidor (los canales IPC de búsqueda y ficha, o Ajustes en SONA-29).
 */
import { app, safeStorage } from 'electron'
import type { SettingsStore } from '../settings/store'
import { BUNDLED_GETSONGBPM_API_KEY } from './bundled'
import { createSecretStore, type SecretStore } from './store'

export function createAppSecretStore(store: SettingsStore): SecretStore {
  return createSecretStore({
    store,
    safeStorage,
    isPackaged: app.isPackaged,
    env: process.env,
    bundled: { getSongBpmApiKey: BUNDLED_GETSONGBPM_API_KEY }
  })
}
