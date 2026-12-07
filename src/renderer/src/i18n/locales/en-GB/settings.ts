import type { CatalogShape } from '@shared/i18n/catalog'
import type { settings as esSettings } from '../es/settings'

export const settings = {
  title: 'Settings',
  pageTitle: '{{section}} · Settings',
  sectionsLabel: 'Settings sections',
  sections: {
    piano: 'Piano',
    ai: 'AI',
    appearance: 'Appearance and accessibility',
    language: 'Language',
    about: 'About'
  },
  notYetAvailable: 'This section is not available yet.',
  piano: {
    device: 'Piano',
    connectHint: 'Connect the piano by USB and switch it on. Sona detects it without restarting.'
  },
  language: 'Language',
  systemLanguage: 'System language ({{language}})',
  languageNames: {
    es: 'Spanish',
    enGB: 'English (UK)'
  },
  noteNaming: 'Note names'
} as const satisfies CatalogShape<typeof esSettings>
