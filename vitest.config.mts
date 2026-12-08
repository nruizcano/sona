import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Vitest no lee `electron.vite.config.ts`: los alias están duplicados a propósito.
// Si cambias uno, cambia el otro (ADR 0011 D2).
const alias = {
  '@shared': resolve(import.meta.dirname, 'src/shared'),
  '@renderer': resolve(import.meta.dirname, 'src/renderer/src')
}

export default defineConfig({
  resolve: { alias },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          // main, preload y shared (código puro: así se comprueba que no depende del DOM),
          // y los scripts de Node del repo.
          name: 'node',
          environment: 'node',
          // Los tests de la BD (copias con VACUUM INTO, restaurar) hacen E/S real de
          // SQLite y en el runner de CI pueden pasar de los 5 s por defecto.
          testTimeout: 30_000,
          include: ['src/{main,preload,shared}/**/*.test.ts', 'scripts/**/*.test.{ts,mjs}']
        }
      },
      {
        extends: true,
        plugins: [react()],
        test: {
          name: 'renderer',
          environment: 'jsdom',
          include: ['src/renderer/**/*.test.{ts,tsx}'],
          setupFiles: ['src/renderer/src/test/setup.ts'],
          // El test de contraste (ADR 0014 D9) y el del espaciado del texto
          // (SONA-44) leen tokens.css y theme.css con `?raw`: sin esto, Vitest
          // sustituye los .css por un módulo vacío.
          css: { include: [/styles[\\/](tokens|theme)\.css/] }
        }
      }
    ]
  }
})
