/**
 * Nueva canción (P2, SONA-24). En M1 se crea solo la canción (cover a mano o
 * composición propia), sin arreglo; importar llega en M2. Los límites de los
 * errores (`{{max}}`, `{{min}}`) salen de las constantes del contrato.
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
    submit: 'Crear cover'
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
