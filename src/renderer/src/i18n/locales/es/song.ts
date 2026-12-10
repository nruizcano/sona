/**
 * Ficha de canción (P3; SONA-35, H-030 y H-031): cabecera, secciones con su
 * procedencia y su estado, y la consulta a las fuentes. Corregir la ficha
 * (SONA-36, H-032): editar, quitar la edición y verificar.
 */
export const song = {
  loadingTitle: 'Cargando canción…',
  loadingSheet: 'Cargando la ficha…',
  original: 'Composición propia',
  header: {
    // Enlace a la grabación de MusicBrainz elegida al crear el cover. Tras
    // corregir el título ya no es la fuente de la cabecera: es «la grabación».
    musicBrainz: 'Grabación en MusicBrainz',
    edit: 'Editar',
    // Nombre accesible del botón «Editar» de la cabecera: dice qué se edita.
    editName: {
      cover: 'Editar título, artista, álbum y año',
      original: 'Editar título, álbum y año'
    },
    album: 'Álbum (opcional)',
    year: 'Año (opcional)',
    errors: {
      albumTooLong: 'El álbum puede tener como mucho {{max}} caracteres. Acórtalo.',
      albumControlCharacters: 'Quita los tabuladores y saltos de línea del álbum.',
      year: 'Escribe el año con cuatro cifras, del {{min}} al {{max}}, o déjalo vacío.'
    },
    saveError: 'No se han podido guardar los datos de la canción.',
    // Tras cambiar el título o el artista de un cover (lo ya consultado no se borra).
    refetchSuggestion:
      'Has cambiado el título o el artista. Vuelve a consultar las fuentes para buscar los datos con los nuevos; lo que ya tienes se conserva.'
  },
  // Estado de la consulta a las fuentes (solo covers).
  fetch: {
    never: 'Aún no se han consultado las fuentes de datos.',
    fetching: 'Consultando las fuentes de datos…',
    done: 'Fuentes consultadas el {{date}}.',
    refetch: 'Volver a consultar las fuentes',
    error: 'No se han podido consultar las fuentes de datos.',
    retry: 'Reintentar',
    offline:
      'Parece que no hay conexión. Ves lo que hay guardado; vuelve a consultar las fuentes cuando tengas conexión.'
  },
  // Anuncios de la región viva (lectores de pantalla), sin saturar.
  announce: {
    arrived: 'Ya hay datos en {{sections}}.',
    finished: 'Consulta de las fuentes terminada.',
    finishedWithFailures:
      'Consulta de las fuentes terminada. Alguna fuente no ha respondido: lo verás en su sección.',
    // Acciones de la autora (SONA-36). `{{field}}` es el nombre del dato ("Tonalidad").
    saved: '{{field}}: guardado.',
    removed: '{{field}}: se ha quitado tu edición.',
    verified: '{{field}}: valor marcado como verificado.',
    unverified: '{{field}}: el valor ya no está marcado como verificado.',
    headerSaved: 'Datos de la canción guardados.'
  },
  sections: {
    musicalData: 'Datos musicales',
    chords: 'Acordes',
    structure: 'Estructura',
    range: 'Ámbito de la melodía',
    lyrics: 'Letra',
    context: 'Contexto',
    arrangements: 'Arreglos de esta canción'
  },
  fields: {
    key: 'Tonalidad',
    tempo: 'Tempo',
    timeSignature: 'Compás',
    about: 'De qué trata'
  },
  empty: {
    field: 'Sin datos.',
    chords: 'Aún no hay acordes de esta canción.',
    structure: 'Aún no hay estructura de esta canción.',
    range: 'Aún no se conoce el ámbito de la melodía.',
    lyrics: 'Aún no hay letra de esta canción.',
    context: 'Aún no hay contexto de esta canción.',
    arrangements: 'Aún no hay arreglos de esta canción.'
  },
  // Una sección cuya fuente aún no ha respondido.
  pending: 'Consultando {{source}}…',
  value: {
    verified: 'Verificado',
    // Valores que no coinciden (H-031 CA2).
    others: 'Otros valores',
    othersHint: 'Las fuentes no coinciden. Se usa el primero; puedes elegir otro.',
    use: 'Usar este valor',
    viewSource: 'Ver en {{source}}',
    selectError: 'No se ha podido elegir este valor.',
    // Marcar un valor de una fuente o de la IA como verificado sin cambiarlo (H-032 CA3).
    verify: 'Marcar como verificado',
    unverify: 'Quitar verificado',
    verifyError: 'No se ha podido cambiar si este valor está verificado.',
    // Borra el valor de la autora y vuelve a la elección automática (solo covers).
    removeEdit: 'Quitar mi edición',
    removeEditError: 'No se ha podido quitar tu edición.'
  },
  // Corregir un dato (H-032 CA1). Los nombres accesibles dicen qué se edita (WCAG 2.5.3:
  // empiezan por el texto visible, «Editar» o «Añadir»).
  edit: {
    edit: 'Editar',
    add: 'Añadir',
    editName: {
      key: 'Editar tonalidad',
      tempo: 'Editar tempo',
      timeSignature: 'Editar compás',
      lyrics: 'Editar letra',
      about: 'Editar «De qué trata»'
    },
    addName: {
      key: 'Añadir tonalidad',
      tempo: 'Añadir tempo',
      timeSignature: 'Añadir compás',
      // Visible tal cual (no «Añadir»): en P3 la letra que falta se pega.
      lyrics: 'Pegar la letra',
      about: 'Añadir «De qué trata»'
    },
    save: 'Guardar',
    cancel: 'Cancelar',
    saveError: 'No se ha podido guardar.',
    about: {
      label: 'De qué trata',
      description: 'Separa los párrafos con una línea en blanco.',
      errors: {
        required: 'Escribe el texto, o cancela para dejarlo como estaba.',
        tooLong: 'El texto puede tener como mucho {{max}} caracteres. Acórtalo.',
        controlCharacters:
          'Quita los caracteres especiales invisibles del texto (por ejemplo, al pegarlo).'
      }
    },
    // Letra pegada por la autora (SONA-37, H-034 CA1). Es de uso personal: no se comparte.
    lyrics: {
      label: 'Letra',
      description: 'Pega la letra tal como la tengas, con sus saltos de línea.',
      // Solo desde el 90 % del máximo; no es una región viva (no interrumpe al escribir).
      remaining_one: 'Queda {{count, number}} carácter de {{max, number}}.',
      remaining_many: 'Quedan {{count, number}} de caracteres de {{max, number}}.',
      remaining_other: 'Quedan {{count, number}} caracteres de {{max, number}}.',
      over_one: 'Sobra {{count, number}} carácter: el máximo es {{max, number}}.',
      over_many: 'Sobran {{count, number}} de caracteres: el máximo es {{max, number}}.',
      over_other: 'Sobran {{count, number}} caracteres: el máximo es {{max, number}}.',
      instrumental: 'Esta canción no tiene letra (instrumental)',
      errors: {
        required: 'Pega la letra, marca que es instrumental o cancela para dejarla como estaba.',
        tooLong: 'La letra puede tener como mucho {{max, number}} caracteres. Acórtala.',
        controlCharacters:
          'Quita los caracteres especiales invisibles de la letra (por ejemplo, al pegarla).'
      }
    }
  },
  lyrics: {
    instrumental: 'Es una canción instrumental: no tiene letra.',
    // LRCLIB no la tiene (P3): se ofrece pegarla.
    notFound: 'No encontrada: pégala aquí.'
  },
  context: {
    sources: 'Fuentes',
    license: 'Texto de Wikipedia bajo licencia {{license}}.'
  },
  arrangement: {
    key: 'Tonalidad',
    lastEdited: 'Última edición',
    noKey: 'Sin tonalidad'
  },
  // Por qué una fuente no ha dado sus datos (`SourceFailureCode`). El nombre de la fuente es una marca.
  failure: {
    NETWORK_ERROR:
      'No se ha podido conectar con {{source}}. Comprueba la conexión y vuelve a consultar las fuentes.',
    SERVICE_UNAVAILABLE: '{{source}} no responde ahora mismo. Vuelve a intentarlo más tarde.',
    RATE_LIMITED:
      '{{source}} ha recibido demasiadas peticiones. Espera un poco y vuelve a consultar las fuentes.',
    INVALID_RESPONSE:
      '{{source}} ha enviado una respuesta que Sona no entiende. Vuelve a intentarlo más tarde.',
    NO_API_KEY: '{{source}} necesita una clave que esta versión de Sona no tiene.',
    INVALID_API_KEY: 'La clave de {{source}} que usa Sona ya no es válida.',
    // GetSongBPM: la clave va incluida en la app (ADR 0016). Si falta, no es culpa de la usuaria.
    getSongBpm: {
      NO_API_KEY:
        'Esta versión de Sona no incluye la clave de GetSongBPM, el servicio de tempo y tonalidad, así que no se ha consultado. Las demás fuentes funcionan.',
      INVALID_API_KEY:
        'La clave de GetSongBPM, el servicio de tempo y tonalidad, que incluye esta versión de Sona ya no es válida. Se arreglará en una versión nueva; las demás fuentes funcionan.'
    },
    notFound: {
      GetSongBPM: 'GetSongBPM no tiene el tempo ni la tonalidad de esta canción.',
      LRCLIB: 'LRCLIB no tiene la letra de esta canción.',
      Wikipedia: 'Wikipedia no tiene un artículo sobre esta canción.'
    }
  },
  notFound: {
    title: 'No se ha encontrado esta canción',
    text: 'Puede que se haya borrado o que el enlace sea antiguo.'
  },
  error: {
    title: 'No se ha podido abrir la canción',
    retry: 'Reintentar'
  },
  backToLibrary: 'Ir a Mi librería'
} as const
