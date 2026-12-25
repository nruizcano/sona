import type { CatalogShape } from '@shared/i18n/catalog'
import type { shell as esShell } from '../es/shell'

export const shell = {
  nav: {
    label: 'Main',
    home: 'Home',
    library: 'My library',
    newSong: 'New',
    settings: 'Settings',
    fold: 'Collapse the sidebar',
    unfold: 'Expand the sidebar',
    uiCatalog: 'Sample page (development)'
  },
  midi: {
    label: 'MIDI piano',
    pending: 'Searching…',
    notConnected: 'Not connected',
    unsupported: 'Web MIDI not available',
    denied: 'MIDI permission denied',
    error: 'Cannot access MIDI',
    linkLabel: 'MIDI piano: {{status}}',
    connected: 'Piano connected: {{name}}',
    disconnected: 'Piano disconnected: {{name}}'
  },
  notFound: {
    title: 'This screen could not be found',
    text: 'The link may be out of date, or what you were looking for may have been deleted.',
    backToLibrary: 'Go to My library'
  },
  error: {
    title: 'Something went wrong',
    text: 'This screen could not be displayed. Please try again from My library.',
    backToLibrary: 'Go to My library'
  }
} as const satisfies CatalogShape<typeof esShell>
