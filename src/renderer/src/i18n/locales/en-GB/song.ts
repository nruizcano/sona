import type { CatalogShape } from '@shared/i18n/catalog'
import type { song as esSong } from '../es/song'

export const song = {
  loadingTitle: 'Loading song…',
  loadingSheet: 'Loading the song sheet…',
  original: 'Original composition',
  header: {
    musicBrainz: 'Recording on MusicBrainz',
    edit: 'Edit',
    editName: {
      cover: 'Edit title, artist, album and year',
      original: 'Edit title, album and year'
    },
    album: 'Album (optional)',
    year: 'Year (optional)',
    errors: {
      albumTooLong: 'The album can be at most {{max}} characters long. Shorten it.',
      albumControlCharacters: 'Remove the tabs and line breaks from the album.',
      year: 'Enter the year with four digits, from {{min}} to {{max}}, or leave it empty.'
    },
    saveError: 'The song details could not be saved.',
    refetchSuggestion:
      'You have changed the title or the artist. Check the sources again to look for details with the new ones; what you already have is kept.'
  },
  fetch: {
    never: 'The data sources have not been checked yet.',
    fetching: 'Checking the data sources…',
    done: 'Data sources checked on {{date}}.',
    refetch: 'Check the sources again',
    error: 'The data sources could not be checked.',
    retry: 'Try again',
    offline:
      'You seem to be offline. You are seeing what is saved; check the sources again when you are back online.'
  },
  announce: {
    arrived: 'New details in {{sections}}.',
    finished: 'Finished checking the sources.',
    finishedWithFailures:
      'Finished checking the sources. Some sources did not respond: see their sections.',
    saved: '{{field}}: saved.',
    removed: '{{field}}: your edit has been removed.',
    verified: '{{field}}: value marked as checked.',
    unverified: '{{field}}: the value is no longer marked as checked.',
    headerSaved: 'Song details saved.'
  },
  sections: {
    musicalData: 'Musical details',
    chords: 'Chords',
    structure: 'Structure',
    range: 'Melody range',
    lyrics: 'Lyrics',
    context: 'Background',
    arrangements: 'Arrangements of this song'
  },
  fields: {
    key: 'Key',
    tempo: 'Tempo',
    timeSignature: 'Time signature',
    about: 'What it is about'
  },
  empty: {
    field: 'No details.',
    chords: 'There are no chords for this song yet.',
    structure: 'There is no structure for this song yet.',
    range: 'The melody range is not known yet.',
    lyrics: 'There are no lyrics for this song yet.',
    context: 'There is no background for this song yet.',
    arrangements: 'There are no arrangements of this song yet.'
  },
  pending: 'Checking {{source}}…',
  value: {
    verified: 'Checked',
    others: 'Other values',
    othersHint: 'The sources do not agree. The first one is used; you can choose another.',
    use: 'Use this value',
    viewSource: 'View on {{source}}',
    selectError: 'This value could not be chosen.',
    verify: 'Mark as checked',
    unverify: 'Remove checked mark',
    verifyError: 'Sona could not change whether this value is checked.',
    removeEdit: 'Remove my edit',
    removeEditError: 'Your edit could not be removed.'
  },
  edit: {
    edit: 'Edit',
    add: 'Add',
    editName: {
      key: 'Edit key',
      tempo: 'Edit tempo',
      timeSignature: 'Edit time signature',
      lyrics: 'Edit lyrics',
      about: 'Edit “What it is about”'
    },
    addName: {
      key: 'Add key',
      tempo: 'Add tempo',
      timeSignature: 'Add time signature',
      lyrics: 'Paste the lyrics',
      about: 'Add “What it is about”'
    },
    save: 'Save',
    cancel: 'Cancel',
    saveError: 'This could not be saved.',
    about: {
      label: 'What it is about',
      description: 'Separate paragraphs with a blank line.',
      errors: {
        required: 'Enter the text, or cancel to leave it as it was.',
        tooLong: 'The text can be at most {{max}} characters long. Shorten it.',
        controlCharacters:
          'Remove the invisible special characters from the text (for example, from pasting it).'
      }
    },
    lyrics: {
      label: 'Lyrics',
      description: 'Paste the lyrics as you have them, with their line breaks.',
      remaining_one: '{{count, number}} character left out of {{max, number}}.',
      remaining_other: '{{count, number}} characters left out of {{max, number}}.',
      over_one: '{{count, number}} character too many: the maximum is {{max, number}}.',
      over_other: '{{count, number}} characters too many: the maximum is {{max, number}}.',
      instrumental: 'This song has no lyrics (instrumental)',
      errors: {
        required:
          'Paste the lyrics, mark the song as instrumental or cancel to leave them as they were.',
        tooLong: 'The lyrics can be at most {{max, number}} characters long. Shorten them.',
        controlCharacters:
          'Remove the invisible special characters from the lyrics (for example, from pasting them).'
      }
    }
  },
  lyrics: {
    instrumental: 'This is an instrumental song: it has no lyrics.',
    notFound: 'Not found: paste them here.'
  },
  context: {
    sources: 'Sources',
    license: 'Wikipedia text under the {{license}} licence.'
  },
  arrangement: {
    key: 'Key',
    lastEdited: 'Last edited',
    noKey: 'No key'
  },
  failure: {
    NETWORK_ERROR:
      'Sona could not connect to {{source}}. Check your connection and check the sources again.',
    SERVICE_UNAVAILABLE: '{{source}} is not responding right now. Try again later.',
    RATE_LIMITED:
      '{{source}} has received too many requests. Wait a moment and check the sources again.',
    INVALID_RESPONSE: '{{source}} sent a reply that Sona does not understand. Try again later.',
    NO_API_KEY: '{{source}} needs a key that this version of Sona does not have.',
    INVALID_API_KEY: 'The {{source}} key that Sona uses is no longer valid.',
    getSongBpm: {
      NO_API_KEY:
        'This version of Sona does not include the key for GetSongBPM, the tempo and key service, so it was not checked. The other sources work.',
      INVALID_API_KEY:
        'The key for GetSongBPM, the tempo and key service, included in this version of Sona is no longer valid. A new version will fix it; the other sources work.'
    },
    notFound: {
      GetSongBPM: 'GetSongBPM does not have the tempo or key of this song.',
      LRCLIB: 'LRCLIB does not have the lyrics of this song.',
      Wikipedia: 'Wikipedia does not have an article about this song.'
    }
  },
  notFound: {
    title: 'This song could not be found',
    text: 'It may have been deleted, or the link may be out of date.'
  },
  error: {
    title: 'The song could not be opened',
    retry: 'Try again'
  },
  backToLibrary: 'Go to My library'
} as const satisfies CatalogShape<typeof esSong>
