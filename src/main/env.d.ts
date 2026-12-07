// Variables de compilación de `main` (`import.meta.env`, sustituidas por
// electron-vite). Solo las de prefijo `MAIN_VITE_` llegan a este proceso.

interface ImportMetaEnv {
  /** Clave de GetSongBPM incluida en el build (ADR 0016). Solo se lee en `secrets/bundled.ts`. */
  readonly MAIN_VITE_GETSONGBPM_API_KEY?: string
}
