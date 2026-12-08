/**
 * Nueva canción (P2, SONA-24 y SONA-28). En M1 se crea solo la canción (cover
 * buscado en MusicBrainz o a mano, o composición propia), sin arreglo;
 * importar llega en M2. Los límites de los errores (`{{max}}`, `{{min}}`) salen
 * de las constantes del contrato.
 */
export const newSong = {
  title: 'Nueva canción',
  kindLabel: '¿Qué vas a crear?',
  kinds: {
    cover: 'Cover',
    original: 'Composición'
  },
  cover: {
    intro: 'Una canción de otra persona. Basta con el título y el artista.',
    submit: 'Crear cover',
    manual: 'Introducir a mano',
    backToSearch: 'Buscar la canción'
  },
  /** Buscar el cover en MusicBrainz (H-020). */
  search: {
    intro:
      'Una canción de otra persona. Búscala para rellenar sus datos; si no la encuentras, introdúcela a mano.',
    artistLabel: 'Artista (opcional)',
    submit: 'Buscar',
    searching: 'Buscando…',
    resultsTitle: 'Resultados',
    count_one: '{{count, number}} resultado.',
    count_many: '{{count, number}} de resultados.',
    count_other: '{{count, number}} resultados.',
    empty: 'No hay resultados para «{{title}}».',
    emptyHint: 'Prueba con otro título o sin el artista, o introdúcela a mano.',
    errorTitle: 'No se ha podido buscar.',
    // Región viva tras un reintento que vuelve a fallar (el aviso de error no cambia).
    stillFailing: 'Sigue sin poder buscarse. Puedes reintentarlo más tarde o introducirla a mano.',
    resultsLabel: 'Canciones encontradas',
    inLibrary: 'Ya está en tu librería.',
    create: 'Crear cover',
    // Nombre accesible del botón de cada resultado: contiene el texto visible (WCAG 2.5.3).
    createName: 'Crear cover de «{{title}}», de {{artist}}',
    open: 'Abrir su ficha',
    openName: 'Abrir su ficha: «{{title}}», de {{artist}}',
    // Va seguido del enlace a MusicBrainz (marca, no se traduce).
    source: 'Fuente de los datos:'
  },
  original: {
    intro: 'Una canción tuya: su título y los datos con los que empieza.',
    submit: 'Crear composición'
  },
  fields: {
    title: {
      label: 'Título',
      errors: {
        required: 'Escribe el título.',
        tooLong: 'El título puede tener como mucho {{max}} caracteres. Acórtalo.',
        controlCharacters: 'Quita los tabuladores y saltos de línea del título.'
      }
    },
    artist: {
      label: 'Artista',
      errors: {
        required: 'Escribe el artista.',
        tooLong: 'El artista puede tener como mucho {{max}} caracteres. Acórtalo.',
        controlCharacters: 'Quita los tabuladores y saltos de línea del artista.'
      }
    },
    key: {
      label: 'Tonalidad',
      major: 'Mayores',
      minor: 'Menores'
    },
    timeSignature: {
      legend: 'Compás',
      beats: 'Numerador',
      beatType: 'Denominador',
      beatsError: 'Escribe un número entero del {{min}} al {{max}}.'
    },
    tempo: {
      label: 'Tempo (BPM)',
      // `{{unit}}` es la figura del pulso, del formateador musical: "negra", "negra con puntillo".
      description: 'Pulsos por minuto; el pulso es la {{unit}}.',
      descriptionWithoutUnit: 'Pulsos por minuto.',
      error: 'Escribe un número entero del {{min}} al {{max}}.'
    }
  }
} as const
