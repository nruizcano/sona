import type { CatalogShape } from '@shared/i18n/catalog'
import type { library as esLibrary } from '../es/library'

export const library = {
  title: 'My library',
  newSong: 'New song',
  loading: 'Loading your songs…',
  songsLabel: 'Songs',
  error: {
    title: 'Your library could not be loaded.',
    retry: 'Try again'
  },
  empty: {
    welcome: 'Welcome to Sona.',
    text: 'Your songs and their arrangements will appear here. Start by creating one: a cover or a composition of your own.',
    action: 'Create your first song'
  },
  original: 'Original composition',
  kinds: {
    cover: 'Cover',
    original: 'Composition'
  },
  origins: {
    created: 'Arrangement',
    imported: 'Imported'
  },
  facts: {
    kind: 'Type',
    originalKey: 'Original key',
    key: 'Key',
    arrangements: 'Arrangements',
    origin: 'Origin',
    lastEdited: 'Last edited'
  },
  noKey: {
    visible: '—',
    spoken: 'No key'
  },
  profileOnly: 'Song profile only',
  showArrangements: 'Show arrangements',
  hideArrangements: 'Hide arrangements'
} as const satisfies CatalogShape<typeof esLibrary>
