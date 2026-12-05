import { common } from './common'
import { errors } from './errors'
import { settings } from './settings'

/**
 * Catálogo de referencia (`SOURCE_LOCALE`, ADR 0012 D5): español de España,
 * tuteo, sin "por favor" en los botones (D11). Un *namespace* por área.
 */
export const es = { common, errors, settings } as const
