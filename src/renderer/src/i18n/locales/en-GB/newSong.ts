import type { CatalogShape } from '@shared/i18n/catalog'
import type { newSong as esNewSong } from '../es/newSong'

export const newSong = {
  title: 'New score',
  placeholder: 'This is where you will create a cover or your own composition.'
} as const satisfies CatalogShape<typeof esNewSong>
