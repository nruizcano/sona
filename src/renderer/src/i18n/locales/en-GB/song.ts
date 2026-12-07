import type { CatalogShape } from '@shared/i18n/catalog'
import type { song as esSong } from '../es/song'

export const song = {
  loadingTitle: 'Loading song…',
  original: 'Original composition',
  musicalData: 'Musical details',
  key: 'Key',
  timeSignature: 'Time signature',
  tempo: 'Tempo',
  pending: 'There are no other details for this song yet. You will be able to complete it later.',
  notFound: {
    title: 'This song could not be found',
    text: 'It may have been deleted, or the link may be out of date.'
  },
  error: {
    title: 'The song could not be opened'
  },
  backToLibrary: 'Go to My library'
} as const satisfies CatalogShape<typeof esSong>
