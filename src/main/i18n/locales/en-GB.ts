import type { CatalogShape } from '@shared/i18n/catalog'
import type { es } from './es'

/**
 * Textos que muestra `main` en inglés británico (ADR 0012 D5, D6 y D11):
 * ortografía -ise, *colour*, *dialogue*…, y terminología de
 * `docs/musica/terminologia.md`. Mismas claves que `es.ts`: lo comprueban el
 * typecheck (`satisfies`) y `catalog.test.ts`.
 */
export const enGB = {
  main: {}
} as const satisfies CatalogShape<typeof es>
