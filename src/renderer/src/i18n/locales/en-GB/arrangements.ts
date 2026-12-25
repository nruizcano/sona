import type { CatalogShape } from '@shared/i18n/catalog'
import type { arrangements as source } from '../es/arrangements'

export const arrangements = {
  names: {
    default: 'Arrangement {{number, number}}',
    copy: '{{name}} (copy)',
    copyNumber: '{{name}} (copy {{number, number}})'
  },
  fields: {
    name: {
      label: 'Name',
      errors: {
        required: 'Enter a name for the arrangement.',
        tooLong: 'The name can have at most {{max}} characters. Shorten it.',
        controlCharacters: 'Remove the tabs and line breaks from the name.'
      }
    }
  },
  cancel: 'Cancel',
  create: {
    action: 'New arrangement',
    actionName: 'New arrangement of “{{title}}”',
    title: 'New arrangement of “{{title}}”',
    description:
      'The key, time signature and tempo come from the song details, if known. Change them if you like: the song details stay the same.',
    loading: 'Loading the song details…',
    loadError: 'The song details could not be loaded.',
    retry: 'Try again',
    submit: 'Create arrangement',
    error: 'The arrangement could not be created.',
    done: 'Arrangement created: {{name}}.'
  },
  rename: {
    action: 'Rename',
    actionName: 'Rename “{{name}}”',
    title: 'Rename the arrangement',
    submit: 'Save',
    error: 'The name could not be changed.',
    done: 'Name changed: {{name}}.'
  },
  duplicate: {
    action: 'Duplicate',
    actionName: 'Duplicate “{{name}}”',
    error: 'The arrangement could not be duplicated.',
    done: 'Arrangement duplicated: {{name}}.'
  },
  delete: {
    action: 'Delete',
    actionName: 'Delete “{{name}}”',
    title: 'Delete the arrangement “{{name}}”?',
    description:
      'Its score and recordings will be deleted. The song and its details stay. This cannot be undone.',
    confirm: 'Delete arrangement',
    error: 'The arrangement could not be deleted.',
    done: 'Arrangement deleted: {{name}}.'
  }
} as const satisfies CatalogShape<typeof source>
