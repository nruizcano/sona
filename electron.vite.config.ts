import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

// Alias compartidos por los tres procesos. `@shared` apunta a código puro
// (sin Node ni DOM) que importan main, preload y renderer.
// `vitest.config.mts` repite estos alias (Vitest no lee este fichero): si cambias
// uno, cambia el otro (ADR 0011 D2).
const sharedAlias = { '@shared': resolve(__dirname, 'src/shared') }

/**
 * Copia las migraciones de drizzle-kit a `out/main/migrations` (ADR 0009 D5):
 * main las lee con `fs` al arrancar desde `join(__dirname, 'migrations')`, en
 * desarrollo y empaquetada (dentro de `app.asar`, que `fs` de Electron sabe
 * leer). Solo hacen falta los `.sql` y `meta/_journal.json`; los *snapshots* son
 * para drizzle-kit. Funciona igual con `electron-vite dev` (que también compila
 * main a `out/`) y vuelve a copiarlas si cambian.
 */
function dbMigrations(): Plugin {
  const folder = resolve(__dirname, 'src/main/db/migrations')
  const files = (): string[] => [
    ...readdirSync(folder).filter((name) => name.endsWith('.sql')),
    'meta/_journal.json'
  ]
  return {
    name: 'sona:db-migrations',
    buildStart() {
      for (const file of files()) this.addWatchFile(join(folder, file))
    },
    generateBundle() {
      for (const file of files()) {
        this.emitFile({
          type: 'asset',
          fileName: `migrations/${file}`,
          source: readFileSync(join(folder, file))
        })
      }
    }
  }
}

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
    plugins: [dbMigrations()]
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
    // Tailwind CSS 4 (ADR 0014 D1). Vitest no lo necesita: los tests no evalúan CSS.
    plugins: [react(), tailwindcss()]
  }
})
