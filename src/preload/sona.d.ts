import type { SonaApi } from '@shared/ipc/api'

// Tipo de `window.sona` para el renderer. Lo implementa `src/preload/index.ts`.
declare global {
  interface Window {
    readonly sona: SonaApi
  }
}

export {}
