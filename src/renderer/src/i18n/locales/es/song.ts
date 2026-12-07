/**
 * Ficha de canción (P3). En SONA-24 solo la ficha mínima de solo lectura; la
 * completa (procedencia, edición, resto de secciones) llega con SONA-35.
 */
export const song = {
  loadingTitle: 'Cargando canción…',
  original: 'Composición propia',
  musicalData: 'Datos musicales',
  key: 'Tonalidad',
  timeSignature: 'Compás',
  tempo: 'Tempo',
  pending: 'Todavía no hay más datos de esta canción. Podrás completar la ficha más adelante.',
  notFound: {
    title: 'No se ha encontrado esta canción',
    text: 'Puede que se haya borrado o que el enlace sea antiguo.'
  },
  error: {
    title: 'No se ha podido abrir la canción'
  },
  backToLibrary: 'Ir a Mi librería'
} as const
