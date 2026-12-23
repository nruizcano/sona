/**
 * Mi librería (P1, SONA-25, H-010): canciones agrupadas con sus arreglos.
 * Búsqueda, filtros y orden: SONA-26, H-011.
 */
export const library = {
  title: 'Mi librería',
  newSong: 'Nueva canción',
  loading: 'Cargando tus canciones…',
  songsLabel: 'Canciones',
  /** Nombres de las dos zonas de la vista partida (SONA-54). */
  regions: {
    list: 'Lista de canciones',
    sheet: 'Ficha de la canción'
  },
  /** Al volver de la ficha tras borrar la canción (SONA-50). */
  deleted: 'Se ha borrado «{{title}}».',
  error: {
    title: 'No se ha podido cargar tu librería.',
    retry: 'Reintentar'
  },
  empty: {
    welcome: 'Te damos la bienvenida a Sona.',
    text: 'Aquí verás tus canciones y sus arreglos. Empieza por crear una: un cover o una composición tuya.',
    action: 'Crea tu primera canción'
  },
  /** Se muestra en lugar del artista en las composiciones propias. */
  original: 'Composición propia',
  kinds: {
    cover: 'Cover',
    original: 'Composición'
  },
  origins: {
    created: 'Arreglo',
    imported: 'Importada'
  },
  facts: {
    kind: 'Tipo',
    originalKey: 'Tonalidad original',
    key: 'Tonalidad',
    arrangements: 'Arreglos',
    origin: 'Origen',
    lastEdited: 'Última edición'
  },
  /** Sin tonalidad: se ve una raya y el lector de pantalla lee el texto. */
  noKey: {
    visible: '—',
    spoken: 'Sin tonalidad'
  },
  /** Canción sin arreglos (H-010 CA3). */
  profileOnly: 'Solo ficha',
  showArrangements: 'Ver arreglos',
  hideArrangements: 'Ocultar arreglos',
  /** Arreglos que no se ven al desplegar porque no cumplen el filtro de origen. */
  hiddenArrangements_one: '{{count, number}} arreglo oculto por el filtro de origen.',
  hiddenArrangements_many: '{{count, number}} de arreglos ocultos por el filtro de origen.',
  hiddenArrangements_other: '{{count, number}} arreglos ocultos por el filtro de origen.',
  /** Búsqueda, filtros y orden (SONA-26, H-011). */
  filters: {
    label: 'Buscar y filtrar',
    search: 'Buscar por título o artista',
    origin: {
      label: 'Origen',
      all: 'Todos',
      created: 'Arreglos',
      imported: 'Importadas sin editar'
    },
    kind: {
      label: 'Tipo',
      all: 'Todos',
      cover: 'Covers',
      original: 'Composiciones'
    },
    key: {
      label: 'Tonalidad',
      all: 'Todas',
      none: 'Sin tonalidad'
    },
    sort: {
      label: 'Ordenar por',
      lastEdited: 'Última edición',
      title: 'Título',
      artist: 'Artista'
    }
  },
  /** Número de canciones que se ven (región viva educada). */
  results_one: '{{count, number}} canción',
  results_many: '{{count, number}} de canciones',
  results_other: '{{count, number}} canciones',
  /** Sin resultados (H-011 CA3). */
  noResults: {
    title: 'Ninguna canción coincide con tu búsqueda y los filtros.',
    text: 'Prueba con otras palabras o quita algún filtro.',
    clear: 'Limpiar filtros'
  }
} as const
