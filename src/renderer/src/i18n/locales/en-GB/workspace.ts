import type { CatalogShape } from '@shared/i18n/catalog'
import type { workspace as source } from '../es/workspace'

export const workspace = {
  title: 'Arrangement',
  loading: 'Opening the arrangement…',
  loadError: 'The arrangement could not be opened',
  retry: 'Try again',
  backToLibrary: 'Go to My library',
  songLink: 'Song sheet for {{title}}',
  save: {
    saved: 'Saved',
    saving: 'Saving…',
    error: 'Not saved',
    errorTitle: 'Your latest changes could not be saved',
    conflict: 'There is a newer saved version than the one you are looking at.',
    stillHere:
      'They are still on screen, but you will lose them if you close Sona or leave without saving them.',
    retry: 'Save again',
    reload: 'Discard and open the saved one'
  },
  leave: {
    title: 'Leave without saving?',
    description: 'Your latest changes could not be saved. If you leave now, you will lose them.',
    discard: 'Leave and lose them',
    stay: 'Stay here'
  },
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
  playback: {
    play: 'Play from here',
    stop: 'Stop',
    loading: 'Getting the sound ready…',
    shortcut: 'Ctrl+Space',
    playing: 'Playing',
    stopped: 'Stopped',
    speed: 'Playback tempo',
    percent: '{{value, number(style: percent)}}',
    hands: 'Hear',
    handOptions: {
      both: 'Both hands',
      right: 'Right hand only',
      left: 'Left hand only'
    },
    noteSound: 'Hear notes when you choose them',
    failed: 'The sound could not be prepared',
    failedHelp: 'Try again. If it keeps happening, close Sona and open it again.'
  },
  history: {
    label: 'History',
    undo: 'Undo (Ctrl+Z)',
    redo: 'Redo (Ctrl+Y)',
    undoDone: 'Undone: {{edit}}',
    redoDone: 'Redone: {{edit}}',
    undoNothing: 'Nothing to undo',
    redoNothing: 'Nothing to redo'
  },
  edits: {
    tempo: 'tempo change'
  },
  zones: {
    score: 'Score',
    waterfall: 'Waterfall',
    piano: 'Piano',
    keyboard: '88-key keyboard'
  },
  waterfall: {
    mode: 'Waterfall',
    modes: {
      simple: 'Simple',
      magic: 'Magic',
      none: 'No animation'
    },
    saveFailed: 'Your choice could not be saved. It will last until you close Sona.',
    magicOff:
      'With high contrast or reduced motion, the magic waterfall looks like the simple one.',
    magicTooSlow:
      'The magic waterfall is slow on this computer, so you now see the simple one. To try it again, choose Simple and then Magic.',
    rising: 'The notes you play rise from their keys',
    falling: 'The notes in the score fall towards their keys'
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
