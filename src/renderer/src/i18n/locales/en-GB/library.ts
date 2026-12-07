import type { CatalogShape } from '@shared/i18n/catalog'
import type { library as esLibrary } from '../es/library'

export const library = {
  title: 'My library',
  placeholder: 'Your songs and their arrangements will appear here.'
} as const satisfies CatalogShape<typeof esLibrary>
