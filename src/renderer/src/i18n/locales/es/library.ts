/**
 * Mi librería (P1, SONA-25, H-010): canciones agrupadas con sus arreglos.
 * Los filtros y la búsqueda (H-011) llegan con su ticket.
 */
export const library = {
  title: 'Mi librería',
  newSong: 'Nueva canción',
  loading: 'Cargando tus canciones…',
  songsLabel: 'Canciones',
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
  hideArrangements: 'Ocultar arreglos'
} as const
