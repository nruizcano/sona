/** Espacio de trabajo de un arreglo (P4, SONA-60). */
export const workspace = {
  // Título mientras no se sabe el nombre del arreglo.
  title: 'Arreglo',
  loading: 'Abriendo el arreglo…',
  loadError: 'No se ha podido abrir el arreglo',
  retry: 'Reintentar',
  backToLibrary: 'Ir a Mi librería',
  songLink: 'Ficha de {{title}}',
  save: {
    saved: 'Guardado',
    saving: 'Guardando…',
    error: 'Sin guardar',
    errorTitle: 'No se han podido guardar los últimos cambios',
    // El arreglo se ha guardado desde otro sitio después de abrirlo.
    conflict: 'Hay una versión guardada más nueva que la que estás viendo.',
    stillHere: 'Siguen en pantalla, pero los perderás si cierras Sona o sales sin guardarlos.',
    retry: 'Volver a guardar',
    reload: 'Descartar y abrir la guardada'
  },
  // Al salir del arreglo sin haber podido guardar.
  leave: {
    title: '¿Salir sin guardar?',
    description: 'No se han podido guardar los últimos cambios. Si sales ahora, los perderás.',
    discard: 'Salir y perderlos',
    stay: 'Seguir aquí'
  },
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
  // Reproducir el arreglo (SONA-68).
  playback: {
    play: 'Reproducir desde aquí',
    stop: 'Parar',
    loading: 'Preparando el sonido…',
    // Atajo de teclado, tal como se ve en el botón.
    shortcut: 'Ctrl+Espacio',
    // Para lectores de pantalla.
    playing: 'Reproduciendo',
    stopped: 'Parado',
    // Porcentaje del tempo escrito en la partitura, que no cambia.
    speed: 'Tempo al reproducir',
    percent: '{{value, number(style: percent)}}',
    hands: 'Suenan',
    handOptions: {
      both: 'Las dos manos',
      right: 'Solo la derecha',
      left: 'Solo la izquierda'
    },
    noteSound: 'Oír las notas al elegirlas',
    failed: 'No se ha podido preparar el sonido',
    failedHelp: 'Vuelve a intentarlo. Si sigue igual, cierra Sona y ábrela otra vez.'
  },
  history: {
    label: 'Historial',
    // Nombre del botón y texto de ayuda, con su atajo.
    undo: 'Deshacer (Ctrl+Z)',
    redo: 'Rehacer (Ctrl+Y)',
    // Para lectores de pantalla. `edit` es uno de `edits`.
    undoDone: 'Deshecho: {{edit}}',
    redoDone: 'Rehecho: {{edit}}',
    undoNothing: 'No hay nada que deshacer',
    redoNothing: 'No hay nada que rehacer'
  },
  // Qué cambia cada paso del historial.
  edits: {
    tempo: 'cambio de tempo'
  },
  zones: {
    score: 'Partitura',
    waterfall: 'Cascada',
    piano: 'Piano',
    keyboard: 'Teclado de 88 teclas'
  },
  waterfall: {
    mode: 'Cascada',
    modes: {
      simple: 'Simple',
      // Halos, humo y chispas al tocar.
      magic: 'Mágica',
      // Solo se iluminan las teclas.
      none: 'Sin animación'
    },
    saveFailed: 'No se ha podido guardar tu elección. Vale hasta que cierres Sona.',
    magicOff: 'Con alto contraste o animaciones reducidas, la cascada mágica se ve como la simple.',
    magicTooSlow:
      'La cascada mágica va lenta en este equipo, así que ahora ves la simple. Para volver a probarla, elige Simple y después Mágica.',
    rising: 'Las notas que tocas suben desde sus teclas',
    falling: 'Las notas de la partitura caen hacia sus teclas'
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
