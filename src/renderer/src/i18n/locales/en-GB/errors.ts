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
    RATE_LIMITED: 'Too many requests in a row. Wait a moment and try again.',
    SONG_ALREADY_EXISTS: 'This song is already in your library, so another one was not created.',
    BACKUP_INVALID:
      "This backup is damaged or isn't a Sona backup, so it can't be restored. Try another one.",
    BACKUP_NEWER_VERSION:
      "This backup is from a newer version of Sona and this version can't use it. Update Sona or choose another backup.",
    DISK_FULL:
      'There is not enough space on the disk. Free up at least {{required}} and try again.',
    FILE_ACCESS_DENIED:
      'Sona could not access the backup files. Another app may be using them: close it and try again.',
    OPEN_FOLDER_FAILED: 'The backups folder could not be opened.',
    RESTORE_ALREADY_PENDING:
      'A backup is already being restored. Sona will restart in a few seconds.'
  },
  actions: {
    openSettings: 'Go to Settings',
    confirm: 'Continue',
    openAnthropicConsole: 'Open console',
    retry: 'Try again'
  }
} as const satisfies CatalogShape<typeof esErrors>
