import type { CatalogShape } from '@shared/i18n/catalog'
import type { common as esCommon } from '../es/common'

export const common = {
  version: 'Version',
  webMidi: 'Web MIDI',
  midiAvailable: 'available',
  midiUnavailable: 'not available',
  loading: 'Loading…',
  uiCatalogLink: 'Interface sample page (development)'
} as const satisfies CatalogShape<typeof esCommon>
