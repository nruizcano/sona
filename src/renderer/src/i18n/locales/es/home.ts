/** Inicio (SONA-55): buscador, composición propia y canciones recientes. */
export const home = {
  title: '¿Qué vas a tocar hoy?',
  /** Título del documento (el de la pantalla es una pregunta). */
  documentTitle: 'Inicio',
  searchLabel: 'Buscar una canción para versionar',
  original: 'O empieza una composición propia',
  recent: 'Sigue donde lo dejaste',
  /** `{{when}}`: "hace 3 horas", "ayer" o una fecha. */
  edited: 'Editada: {{when}}',
  /** Avisos de cada canción reciente. */
  reminders: {
    // `{{fields}}` es una lista de `fields`: "la tonalidad, el tempo y el compás".
    missingOne: 'Falta {{fields}}',
    missing: 'Faltan {{fields}}',
    fields: {
      key: 'la tonalidad',
      tempo: 'el tempo',
      timeSignature: 'el compás',
      chords: 'los acordes',
      lyrics: 'la letra',
      context: 'el contexto'
    },
    unverifiedAi_one: '{{count, number}} dato de IA por verificar',
    unverifiedAi_many: '{{count, number}} de datos de IA por verificar',
    unverifiedAi_other: '{{count, number}} datos de IA por verificar'
  }
} as const
