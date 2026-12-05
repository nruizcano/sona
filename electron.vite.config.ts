import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Alias compartidos por los tres procesos. `@shared` apunta a código puro
// (sin Node ni DOM) que importan main, preload y renderer.
// `vitest.config.mts` repite estos alias (Vitest no lee este fichero): si cambias
// uno, cambia el otro (ADR 0011 D2).
const sharedAlias = { '@shared': resolve(__dirname, 'src/shared') }

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias }
  },
  preload: {
    resolve: { alias: sharedAlias }
  },
  renderer: {
    resolve: {
      alias: {
        ...sharedAlias,
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [react()]
  }
})
