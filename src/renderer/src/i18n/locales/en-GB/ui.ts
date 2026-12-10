import type { CatalogShape } from '@shared/i18n/catalog'
import type { ui as esUi } from '../es/ui'

export const ui = {
  loading: 'Loading…',
  close: 'Close',
  cancel: 'Cancel',
  alertPrefix: {
    danger: 'Error:',
    warning: 'Warning:',
    success: 'Done:',
    info: 'Information:'
  },
  provenance: {
    ai: 'AI, to be checked',
    aiVerified: 'AI, checked',
    user: 'Edited by me',
    source: 'Source:'
  },
  stage: {
    legend: 'Hand legend'
  },
  externalLink: {
    opensInBrowser: '(opens in your browser)'
  }
} as const satisfies CatalogShape<typeof esUi>
