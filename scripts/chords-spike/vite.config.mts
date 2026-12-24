import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = resolve(import.meta.dirname, '../..')

/** Compila la prueba de SONA-53 a `out/spike/` para lanzarla con Electron. */
export default defineConfig({
  root,
  logLevel: 'warn',
  publicDir: false,
  resolve: { alias: { '@shared': resolve(root, 'src/shared') } },
  ssr: { external: ['electron', 'better-sqlite3'] },
  build: {
    ssr: resolve(import.meta.dirname, 'main.ts'),
    outDir: 'out/spike',
    rolldownOptions: { output: { entryFileNames: 'main.mjs' } }
  }
})
