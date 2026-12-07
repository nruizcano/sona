import type { CatalogShape } from '@shared/i18n/catalog'
import type { common as esCommon } from '../es/common'

export const common = {
  version: 'Version',
  webMidi: 'Web MIDI',
  midiAvailable: 'available',
  midiUnavailable: 'not available',
  loading: 'Loading…',
  aiKeyRequired: {
    text: 'To use AI, add your Claude API key in Settings.',
    link: 'Go to Settings › AI'
  },
  aiPaused: {
    title: 'AI paused.',
    budget:
      'You have reached your monthly AI spending limit ({{limit}}). It will resume next month or when you raise the limit. The rest of Sona keeps working.',
    credit:
      'Your Anthropic account has run out of credit. Top up your credit in the Anthropic console and AI will resume on the next attempt. The rest of Sona keeps working.',
    settingsLink: 'Go to Settings › AI',
    consoleLink: 'Top up in the Anthropic console'
  },
  expensiveAction: {
    description:
      'It will cost about {{typical}} (at most {{worstCase}}), approx. It is paid from the credit in your Anthropic account. You can turn these warnings off in Settings › AI.',
    confirm: 'Continue'
  }
} as const satisfies CatalogShape<typeof esCommon>
