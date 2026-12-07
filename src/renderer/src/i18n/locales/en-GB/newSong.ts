import type { CatalogShape } from '@shared/i18n/catalog'
import type { newSong as esNewSong } from '../es/newSong'

export const newSong = {
  title: 'New song',
  kindLabel: 'What are you creating?',
  kinds: {
    cover: 'Cover',
    original: 'Original composition'
  },
  cover: {
    intro: 'A song by someone else. The title and artist are enough.',
    submit: 'Create cover'
  },
  original: {
    intro: 'A song of your own: its title and the details it starts with.',
    submit: 'Create composition'
  },
  fields: {
    title: {
      label: 'Title',
      errors: {
        required: 'Enter the title.',
        tooLong: 'The title can be at most {{max}} characters long. Shorten it.',
        controlCharacters: 'Remove the tabs and line breaks from the title.'
      }
    },
    artist: {
      label: 'Artist',
      errors: {
        required: 'Enter the artist.',
        tooLong: 'The artist can be at most {{max}} characters long. Shorten it.',
        controlCharacters: 'Remove the tabs and line breaks from the artist.'
      }
    },
    key: {
      label: 'Key',
      major: 'Major keys',
      minor: 'Minor keys'
    },
    timeSignature: {
      legend: 'Time signature',
      beats: 'Upper number',
      beatType: 'Lower number',
      beatsError: 'Enter a whole number from {{min}} to {{max}}.'
    },
    tempo: {
      label: 'Tempo (BPM)',
      description: 'Beats per minute; the beat is a {{unit}}.',
      descriptionWithoutUnit: 'Beats per minute.',
      error: 'Enter a whole number from {{min}} to {{max}}.'
    }
  }
} as const satisfies CatalogShape<typeof esNewSong>
