/**
 * Ficha de canción (P3; SONA-35, H-030 y H-031): cabecera, secciones con su
 * procedencia y su estado, y la consulta a las fuentes.
 */
export const song = {
  loadingTitle: 'Cargando canción…',
  loadingSheet: 'Cargando la ficha…',
  original: 'Composición propia',
  header: {
    // Enlace a la grabación de MusicBrainz de la que salen los datos de la cabecera.
    musicBrainz: 'Ver en MusicBrainz'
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
      'Consulta de las fuentes terminada. Alguna fuente no ha respondido: lo verás en su sección.'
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
    selectError: 'No se ha podido elegir este valor.'
  },
  lyrics: {
    instrumental: 'Es una canción instrumental: no tiene letra.'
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
