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
    AI_SONG_UNKNOWN:
      'The AI does not know this song well enough to give you reliable details. Check that the title and artist are spelt correctly, or enter the details yourself. This request did use a little of your credit; what you already had has not changed.',
    AI_NO_SOURCES:
      'The AI found no sources to back up what it wrote, so it was not saved. You can try again or write it yourself. This request did use a little of your credit; what you already had has not changed.',
    AI_RESPONSE_UNUSABLE: {
      refused:
        'The AI declined to answer this request, and it will probably do the same if you repeat it. You can enter the details yourself. This request did use a little of your credit; what you already had has not changed.',
      cut: 'The AI’s reply was too long and arrived cut off, so it was not saved. You can try again or enter the details yourself. This request did use a little of your credit; what you already had has not changed.',
      unfinished:
        'The AI did not finish searching, so nothing was saved. You can try again in a while. This request did use a little of your credit; what you already had has not changed.',
      unreadable:
        'The AI replied in a way that Sona does not understand, so nothing was saved. You can try again or enter the details yourself. This request did use a little of your credit; what you already had has not changed.'
    },
    AI_NOT_APPLICABLE: 'The AI cannot do this for this song. You can enter the details yourself.',
    ENCRYPTION_UNAVAILABLE:
      'Windows encryption is not available, so Sona cannot store or read your key securely. Restart Sona and try again.',
    NETWORK_ERROR: 'Could not connect. Check your internet connection and try again.',
    SERVICE_UNAVAILABLE:
      'The service is not available right now. Please try again in a few minutes.',
    RATE_LIMITED:
      'The service is busy or has received too many requests. Wait a moment and try again.',
    SONG_ALREADY_EXISTS: 'This song is already in your library, so another one was not created.',
    SCORE_NEWER_VERSION:
      'This arrangement was saved with a newer version of Sona. Update Sona to open it.',
    SCORE_UNREADABLE:
      'The saved score is damaged and Sona cannot open it. Nothing has been changed: you can restore a backup in Settings.',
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
