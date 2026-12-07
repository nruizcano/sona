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
  noteNaming: 'Note names',
  about: {
    tagline: 'Your right hand at the piano: arrange, play, learn',
    description:
      'Sona is a desktop app that helps you arrange piano covers and learn songs: it puts together a profile of each song, turns what you play on your piano into a score and lets you ask the assistant whenever you need to.',
    sources: {
      title: 'Data sources',
      intro:
        'Sona uses these services to complete each song profile. The links open in your browser.',
      uses: {
        getSongBpm: 'Key and tempo.',
        musicBrainz: 'Song identification: title, artist, album and year.',
        lrclib: 'Lyrics.',
        wikipedia: 'Background and history of the songs.'
      },
      wikipediaLicense:
        'Wikipedia texts are used under the Creative Commons Attribution-ShareAlike 4.0 licence (CC BY-SA 4.0).',
      wikipediaLicenseLink: 'CC BY-SA 4.0 licence'
    },
    lyrics: {
      title: 'Lyrics',
      notice:
        'Lyrics are shown for your personal use only. Do not share or publish them: their rights belong to their authors.'
    }
  }
} as const satisfies CatalogShape<typeof esSettings>
