/** Espacio de trabajo de un arreglo (P4, SONA-60). */
export const workspace = {
  // Título mientras no se sabe el nombre del arreglo.
  title: 'Arreglo',
  loading: 'Abriendo el arreglo…',
  loadError: 'No se ha podido abrir el arreglo',
  retry: 'Reintentar',
  backToLibrary: 'Ir a Mi librería',
  songLink: 'Ficha de {{title}}',
  modes: {
    label: 'Modo',
    play: 'Tocar/Grabar',
    edit: 'Editar',
    playback: 'Reproducir',
    // Atajo de teclado, tal como se ve en el botón.
    shortcut: 'Ctrl+{{digit}}',
    changed: 'Modo {{mode}}'
  },
  transport: {
    label: 'Transporte',
    position: 'Compás {{bar, number}} de {{last, number}}',
    previousBar: 'Compás anterior',
    nextBar: 'Compás siguiente',
    // Para lectores de pantalla: 6/8 es «6 por 8».
    time: 'Compás de {{beats, number}} por {{beatType, number}}',
    tempo: 'Tempo: {{tempo}}'
  },
  zones: {
    score: 'Partitura',
    waterfall: 'Cascada',
    piano: 'Piano',
    keyboard: 'Teclado de 88 teclas'
  },
  // Partitura sin notas: qué se puede hacer en cada modo.
  empty: {
    play: 'La partitura está vacía. Lo que grabes con el piano aparecerá en ella.',
    edit: 'La partitura está vacía. Añade notas con el ratón o con el teclado.',
    playback:
      'La partitura está vacía, así que no hay nada que reproducir. Graba en Tocar/Grabar o escribe notas en Editar.'
  },
  noPiano: {
    text: 'No hay ningún piano conectado. Sin él puedes editar y reproducir, pero no grabar.',
    link: 'Conectar el piano'
  }
} as const
