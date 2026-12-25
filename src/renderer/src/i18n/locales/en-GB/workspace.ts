import type { CatalogShape } from '@shared/i18n/catalog'
import type { workspace as source } from '../es/workspace'

export const workspace = {
  title: 'Arrangement',
  loading: 'Opening the arrangement…',
  loadError: 'The arrangement could not be opened',
  retry: 'Try again',
  backToLibrary: 'Go to My library',
  songLink: 'Song sheet for {{title}}',
  modes: {
    label: 'Mode',
    play: 'Play/Record',
    edit: 'Edit',
    playback: 'Playback',
    shortcut: 'Ctrl+{{digit}}',
    changed: '{{mode}} mode'
  },
  transport: {
    label: 'Transport',
    position: 'Bar {{bar, number}} of {{last, number}}',
    previousBar: 'Previous bar',
    nextBar: 'Next bar',
    time: 'Time signature {{beats, number}} {{beatType, number}}',
    tempo: 'Tempo: {{tempo}}'
  },
  zones: {
    score: 'Score',
    waterfall: 'Waterfall',
    piano: 'Piano',
    keyboard: '88-key keyboard'
  },
  empty: {
    play: 'The score is empty. What you record on the piano will appear in it.',
    edit: 'The score is empty. Add notes with the mouse or the keyboard.',
    playback:
      'The score is empty, so there is nothing to play back. Record in Play/Record or write notes in Edit.'
  },
  noPiano: {
    text: 'No piano is connected. Without one you can edit and play back, but not record.',
    link: 'Connect the piano'
  }
} as const satisfies CatalogShape<typeof source>
