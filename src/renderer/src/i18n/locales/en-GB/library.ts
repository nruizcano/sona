import type { CatalogShape } from '@shared/i18n/catalog'
import type { library as esLibrary } from '../es/library'

export const library = {
  title: 'My library',
  newSong: 'New song',
  loading: 'Loading your songs…',
  songsLabel: 'Songs',
  regions: {
    list: 'Song list',
    sheet: 'Song sheet'
  },
  deleted: '“{{title}}” has been deleted.',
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
  hideArrangements: 'Hide arrangements',
  hiddenArrangements_one: '{{count, number}} arrangement hidden by the origin filter.',
  hiddenArrangements_other: '{{count, number}} arrangements hidden by the origin filter.',
  filters: {
    label: 'Search and filter',
    search: 'Search by title or artist',
    origin: {
      label: 'Origin',
      all: 'All',
      created: 'Arrangements',
      imported: 'Imported, not yet edited'
    },
    kind: {
      label: 'Type',
      all: 'All',
      cover: 'Covers',
      original: 'Compositions'
    },
    key: {
      label: 'Key',
      all: 'All',
      none: 'No key'
    },
    sort: {
      label: 'Sort by',
      lastEdited: 'Last edited',
      title: 'Title',
      artist: 'Artist'
    }
  },
  results_one: '{{count, number}} song',
  results_other: '{{count, number}} songs',
  noResults: {
    title: 'No songs match your search and filters.',
    text: 'Try different words or remove a filter.',
    clear: 'Clear filters'
  }
} as const satisfies CatalogShape<typeof esLibrary>
