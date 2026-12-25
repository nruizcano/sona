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
 * Catálogo de referencia (`SOURCE_LOCALE`, ADR 0012 D5): español de España,
 * tuteo, sin "por favor" en los botones (D11). Un *namespace* por área.
 */
export const es = {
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
} as const
