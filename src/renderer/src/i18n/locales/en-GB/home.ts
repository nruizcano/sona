import type { CatalogShape } from '@shared/i18n/catalog'
import type { home as esHome } from '../es/home'

export const home = {
  title: 'What are you going to play today?',
  documentTitle: 'Home',
  searchLabel: 'Search for a song to cover',
  original: 'Or start an original composition',
  recent: 'Pick up where you left off',
  edited: 'Edited: {{when}}',
  reminders: {
    missingOne: 'Missing: {{fields}}',
    missing: 'Missing: {{fields}}',
    fields: {
      key: 'key',
      tempo: 'tempo',
      timeSignature: 'time signature',
      chords: 'chords',
      lyrics: 'lyrics',
      context: 'background'
    },
    unverifiedAi_one: '{{count, number}} AI value to verify',
    unverifiedAi_other: '{{count, number}} AI values to verify'
  }
} as const satisfies CatalogShape<typeof esHome>
