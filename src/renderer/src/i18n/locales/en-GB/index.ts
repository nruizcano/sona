import type { CatalogShape } from '@shared/i18n/catalog'
import type { es } from '../es'
import { common } from './common'
import { errors } from './errors'
import { settings } from './settings'
import { ui } from './ui'
import { uiCatalog } from './uiCatalog'

/**
 * Inglés británico (ADR 0012 D11): ortografía -ise, *colour*, *cancelled*… y
 * terminología musical británica (`docs/musica/terminologia.md`).
 */
export const enGB = { common, errors, settings, ui, uiCatalog } as const satisfies CatalogShape<
  typeof es
>
