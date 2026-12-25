/** Partitura (SONA-11). Solo la dibuja; la edición tendrá sus textos. */
export const score = {
  loading: 'Cargando la partitura…',
  fontError: 'No se ha podido cargar la fuente musical. Cierra Sona y vuelve a abrirla.',
  /** Para lectores de pantalla: cada línea de la partitura. */
  system: 'Sistema {{number, number}}, compases {{from, number}} a {{to, number}}',
  systemOneBar: 'Sistema {{number, number}}, compás {{bar, number}}'
} as const
