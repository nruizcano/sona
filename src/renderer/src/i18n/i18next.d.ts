import type { es } from './locales/es'

// Tipado de las claves y placeholders de `t()` en el renderer (ADR 0012 D5):
// una clave que no existe, o sin un placeholder o sin `count`, no compila.
// Solo afecta a tsconfig.web.json; `main` tiene su propia declaración.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: typeof es
  }
}
