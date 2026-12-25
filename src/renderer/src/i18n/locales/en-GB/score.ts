import type { CatalogShape } from '@shared/i18n/catalog'
import type { score as source } from '../es/score'

export const score = {
  loading: 'Loading the score…',
  fontError: 'The music font could not be loaded. Close Sona and open it again.',
  system: 'System {{number, number}}, bars {{from, number}} to {{to, number}}',
  systemOneBar: 'System {{number, number}}, bar {{bar, number}}'
} as const satisfies CatalogShape<typeof source>
