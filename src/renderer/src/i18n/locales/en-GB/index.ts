import type { CatalogShape } from '@shared/i18n/catalog'
import type { es } from '../es'
import { arrangements } from './arrangements'
import { common } from './common'
import { errors } from './errors'
import { home } from './home'
import { library } from './library'
import { newSong } from './newSong'
import { score } from './score'
import { settings } from './settings'
import { shell } from './shell'
import { song } from './song'
import { ui } from './ui'
import { uiCatalog } from './uiCatalog'
import { workspace } from './workspace'

/**
 * Inglés británico (ADR 0012 D11): ortografía -ise, *colour*, *cancelled*… y
 * terminología musical británica (`docs/musica/terminologia.md`).
 */
export const enGB = {
  arrangements,
  common,
  errors,
  home,
  library,
  newSong,
  score,
  settings,
  shell,
  song,
  ui,
  uiCatalog,
  workspace
} as const satisfies CatalogShape<typeof es>
