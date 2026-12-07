import type { CatalogShape } from '@shared/i18n/catalog'
import type { errors as esErrors } from '../es/errors'

export const errors = {
  generic: 'Something went wrong. Please try again.',
  codes: {
    NOT_FOUND: 'It could not be found. It may have been deleted.',
    CONFLICT: 'This changed while you were editing it. The last saved version will be reloaded.',
    CANCELLED: 'Operation cancelled.',
    NO_API_KEY: 'To use AI, add your Anthropic API key in Settings.',
    INVALID_API_KEY: 'The API key is not valid or has expired.',
    BUDGET_EXCEEDED:
      'This action (up to {{estimate}}, approx.) would exceed your monthly AI spending limit ({{limit}}). You have spent {{month}} this month. Raise the limit in Settings or wait until next month; the rest of Sona keeps working.',
    CONFIRMATION_REQUIRED:
      'This action will cost about {{typical}} (at most {{worstCase}}), approx. Do you want to continue?',
    CREDIT_EXHAUSTED:
      'Your Anthropic account has run out of credit. Top up your credit in the Anthropic console and try again. Until then, AI is paused; the rest of Sona keeps working.',
    PROVIDER_LIMIT: 'You have reached the spending limit you set in the Anthropic console.',
    ENCRYPTION_UNAVAILABLE:
      'Windows encryption is not available, so Sona cannot store or read your key securely. Restart Sona and try again.',
    NETWORK_ERROR: 'Could not connect. Check your internet connection and try again.',
    SERVICE_UNAVAILABLE:
      'The service is not available right now. Please try again in a few minutes.',
    RATE_LIMITED: 'Too many requests in a row. Wait a moment and try again.'
  },
  actions: {
    openSettings: 'Go to Settings',
    confirm: 'Continue',
    openAnthropicConsole: 'Open console',
    retry: 'Try again'
  }
} as const satisfies CatalogShape<typeof esErrors>
