import type { CatalogShape } from '@shared/i18n/catalog'
import type { common as esCommon } from '../es/common'

export const common = {
  version: 'Version',
  webMidi: 'Web MIDI',
  midiAvailable: 'available',
  midiUnavailable: 'not available',
  loading: 'Loading…',
  aiKeyRequired: {
    text: 'To use AI, add your Claude API key in Settings.',
    link: 'Go to Settings › AI'
  }
} as const satisfies CatalogShape<typeof esCommon>
