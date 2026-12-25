/**
 * Arreglos de una canción (SONA-27, H-025): crear, renombrar, duplicar y
 * borrar, desde la ficha, la librería y la búsqueda de un cover.
 */
export const arrangements = {
  /** Nombres por defecto: al crearse pasan a ser datos de la usuaria (ADR 0012). */
  names: {
    default: 'Arreglo {{number, number}}',
    copy: '{{name}} (copia)',
    copyNumber: '{{name}} (copia {{number, number}})'
  },
  fields: {
    name: {
      label: 'Nombre',
      errors: {
        required: 'Escribe el nombre del arreglo.',
        tooLong: 'El nombre puede tener como mucho {{max}} caracteres. Acórtalo.',
        controlCharacters: 'Quita los tabuladores y saltos de línea del nombre.'
      }
    }
  },
  cancel: 'Cancelar',
  create: {
    action: 'Nuevo arreglo',
    actionName: 'Nuevo arreglo de «{{title}}»',
    title: 'Nuevo arreglo de «{{title}}»',
    description:
      'La tonalidad, el compás y el tempo son los de la ficha, si se conocen. Cámbialos si quieres: la ficha se queda como está.',
    loading: 'Cargando los datos de la ficha…',
    loadError: 'No se han podido cargar los datos de la ficha.',
    retry: 'Reintentar',
    submit: 'Crear arreglo',
    error: 'No se ha podido crear el arreglo.',
    done: 'Arreglo creado: {{name}}.'
  },
  rename: {
    action: 'Renombrar',
    actionName: 'Renombrar «{{name}}»',
    title: 'Renombrar el arreglo',
    submit: 'Guardar',
    error: 'No se ha podido cambiar el nombre.',
    done: 'Nombre cambiado: {{name}}.'
  },
  duplicate: {
    action: 'Duplicar',
    actionName: 'Duplicar «{{name}}»',
    error: 'No se ha podido duplicar el arreglo.',
    done: 'Arreglo duplicado: {{name}}.'
  },
  delete: {
    action: 'Borrar',
    actionName: 'Borrar «{{name}}»',
    title: '¿Borrar el arreglo «{{name}}»?',
    description:
      'Se borrarán su partitura y sus grabaciones. La canción y su ficha se quedan. No se puede deshacer.',
    confirm: 'Borrar arreglo',
    error: 'No se ha podido borrar el arreglo.',
    done: 'Arreglo borrado: {{name}}.'
  }
} as const
