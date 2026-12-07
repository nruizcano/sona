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
  ai: {
    key: {
      title: 'Claude API key',
      intro:
        "Sona's AI features use your own Claude API key. It is stored encrypted on this computer and never shown again.",
      consoleLink: 'Create a key in the Anthropic console',
      statusLabel: 'Status',
      status: {
        none: 'Not set up',
        stored: 'Set up',
        environment: 'From the environment variable (development)'
      },
      statusError: 'Could not check whether a key is stored.',
      retryStatus: 'Try again',
      fieldLabel: 'API key',
      replaceLabel: 'New API key',
      fieldDescription: 'Paste it here. Sona tests it before saving it.',
      replaceDescription: 'Replaces the current key. Sona tests it before saving it.',
      errors: {
        empty: 'Type or paste your API key.',
        tooLong: 'The key is too long. Check that you pasted only the key.',
        invalid:
          'The API key is not valid or has expired. Check that you copied all of it, or create a new one in the Anthropic console.'
      },
      testAndSave: 'Test and save',
      saveWithoutTesting: 'Save without testing',
      test: 'Test the key',
      delete: {
        trigger: 'Delete the key',
        title: 'Delete the API key?',
        description: 'AI features will be turned off until you add another key.',
        confirm: 'Delete'
      },
      result: {
        saved: 'It works. The key has been saved.',
        tested: 'It works. The key is valid.',
        savedUntested:
          'The key has been saved without testing it. Test it when you are back online.',
        deleted: 'The key has been deleted.',
        deletedEnvironment:
          'The stored key has been deleted. Sona is still using the one from the environment variable (development).'
      }
    }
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
