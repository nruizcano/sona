import type { CatalogShape } from '@shared/i18n/catalog'
import type { settings as esSettings } from '../es/settings'

export const settings = {
  title: 'Settings',
  language: 'Language',
  systemLanguage: 'System language ({{language}})',
  languageNames: {
    es: 'Spanish',
    enGB: 'English (UK)'
  },
  noteNaming: 'Note names'
} as const satisfies CatalogShape<typeof esSettings>
