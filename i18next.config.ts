import { defineConfig } from 'i18next-cli'

/**
 * Configuración de i18next-cli (ADR 0012 D5). Solo se usa `lint`
 * (`npm run i18n:lint`, también en el CI): falla si encuentra textos escritos a
 * mano en JSX o en atributos visibles (`title`, `alt`, `aria-label`…) del
 * renderer, que deberían salir de los catálogos.
 *
 * No se usa `extract` ni `sync`: los catálogos son módulos TypeScript escritos
 * a mano (`as const`), y su paridad la comprueban el typecheck y los tests con
 * `checkCatalogParity` (src/shared/i18n/catalog.ts).
 */
export default defineConfig({
  locales: ['es', 'en-GB'],
  extract: {
    input: ['src/renderer/src/**/*.{ts,tsx}'],
    ignore: [
      'src/renderer/src/**/*.test.{ts,tsx}',
      'src/renderer/src/test/**',
      // Los propios catálogos y tablas de términos.
      'src/renderer/src/i18n/locales/**'
    ],
    output: 'src/renderer/src/i18n/locales/{{language}}/{{namespace}}.ts',
    outputFormat: 'ts',
    defaultNS: 'common',
    primaryLanguage: 'es'
  },
  lint: {
    // La paridad de placeholders la comprueba checkCatalogParity (tests).
    checkTranslationPlaceholders: 'off',
    // Concatenar trozos de frase traducidos está prohibido (ADR 0012 D5): que falle.
    checkConcatenation: 'error'
  }
})
