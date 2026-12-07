import type { CatalogShape } from '@shared/i18n/catalog'
import type { es } from './es'

/**
 * Textos que muestra `main` en inglés británico (ADR 0012 D5, D6 y D11):
 * ortografía -ise, *colour*, *dialogue*…, y terminología de
 * `docs/musica/terminologia.md`. Mismas claves que `es.ts`: lo comprueban el
 * typecheck (`satisfies`) y `catalog.test.ts`.
 */
export const enGB = {
  main: {
    storage: {
      title: 'Sona',
      code: 'Code: {{code}}',
      locked: {
        message: "Another app is using Sona's database.",
        detail: 'It may be open in an SQLite viewer. Close it and select Try again.'
      },
      inaccessible: {
        message: "Sona can't read or write its database.",
        detail: "Check that the data folder exists and that your antivirus isn't blocking it."
      },
      diskFull: {
        message: "There isn't enough space on the disk.",
        detail:
          'Sona needs at least {{required}} of free space. Free up some space and select Try again.'
      },
      corrupt: {
        message: "Sona's database is damaged.",
        detailWithBackup:
          'You can restore the most recent backup ({{date}}). Any later changes will be lost, and the damaged file will be kept separately.',
        detailNoBackup:
          'There are no backups. You can start with an empty database; the damaged file will be kept separately in case it can be recovered.'
      },
      missing: {
        message: "Sona can't find its database.",
        detailWithBackup:
          'It may have been moved or deleted, or quarantined by your antivirus. If you recover it, put it back in the data folder as sona.db and select Try again. You can also restore the most recent backup ({{date}}) or start with an empty database.',
        detailNoBackup:
          'It may have been moved or deleted, or quarantined by your antivirus. If you recover it, put it back in the data folder as sona.db and select Try again. You can also start with an empty database.'
      },
      newerVersion: {
        message: 'This database is from a newer version of Sona.',
        detail: "Install the latest version of Sona to open it. Your data hasn't been changed."
      },
      backupFailed: {
        message: "Sona couldn't make a backup before updating its database.",
        detail: "To keep your data safe, Sona hasn't updated it."
      },
      migrationFailed: {
        message: "Sona couldn't update its database to this version.",
        detail:
          "Your data hasn't changed: the update was undone. There's a backup in the data folder."
      },
      unknown: {
        message: "Sona couldn't open its database."
      },
      restoreConfirm: {
        message: 'Restore the backup from {{date}}?',
        detail: 'Any later changes will be lost. The damaged file will be kept separately.'
      },
      chooseBackup: {
        message: 'Which backup do you want to restore?'
      },
      restoreDone: {
        message: 'The backup from {{date}} has been restored.',
        detail: 'Your previous database has been kept in the backups folder (backups\\previous).'
      },
      restoreFailed: {
        message: "The backup couldn't be restored.",
        detail: 'Sona is still using the database you had; nothing has been changed.'
      },
      startEmptyConfirm: {
        message: 'Start with an empty database?',
        detail:
          "The damaged file will be kept in the backups folder in case it can be recovered. You'll start with no songs or arrangements.",
        detailMissing: "You'll start with no songs or arrangements.",
        backupsKept:
          "The existing backups will be kept separately, in backups\\previous, and won't be deleted."
      },
      button: {
        retry: 'Try again',
        openFolder: 'Open data folder',
        quit: 'Quit',
        restore: 'Restore backup…',
        restoreConfirm: 'Restore',
        chooseOther: 'Choose another…',
        startEmpty: 'Start with an empty database…',
        startEmptyConfirm: 'Start afresh',
        cancel: 'Cancel',
        ok: 'OK'
      }
    }
  }
} as const satisfies CatalogShape<typeof es>
