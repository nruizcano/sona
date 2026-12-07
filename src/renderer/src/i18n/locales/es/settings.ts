/** Pantalla de Ajustes (P7; ADR 0012 D12 punto 5 y ADR 0015 D3). */
export const settings = {
  title: 'Ajustes',
  // Título del documento: "Piano · Ajustes · Sona".
  pageTitle: '{{section}} · Ajustes',
  // Nombre accesible de la lista de secciones.
  sectionsLabel: 'Secciones de Ajustes',
  sections: {
    piano: 'Piano',
    ai: 'IA',
    appearance: 'Apariencia y accesibilidad',
    language: 'Idioma',
    about: 'Acerca de'
  },
  // Secciones que aún no tienen contenido.
  notYetAvailable: 'Esta sección todavía no está disponible.',
  piano: {
    device: 'Piano',
    connectHint: 'Conecta el piano por USB y enciéndelo. Sona lo detecta sin reiniciar.'
  },
  language: 'Idioma',
  // {{language}}: nombre del idioma que resulta del sistema, en el idioma de la interfaz.
  systemLanguage: 'Idioma del sistema ({{language}})',
  languageNames: {
    es: 'español',
    enGB: 'inglés (Reino Unido)'
  },
  noteNaming: 'Nombres de las notas',
  // Ajustes › Acerca de (H-072). Eslogan y descripción: copia literal de docs/producto/identidad.md.
  about: {
    tagline: 'Tu mano derecha al piano: arregla, toca, aprende',
    description:
      'Sona es una app de escritorio que te ayuda a arreglar covers a piano y aprender canciones: reúne la ficha de cada canción, convierte en partitura lo que tocas en tu piano y te deja preguntar al asistente cuando lo necesites.',
    sources: {
      title: 'Fuentes de datos',
      intro:
        'Sona consulta estos servicios para completar la ficha de cada canción. Los enlaces se abren en tu navegador.',
      // Para qué se usa cada fuente (el nombre es una marca y no se traduce).
      uses: {
        getSongBpm: 'Tonalidad y tempo.',
        musicBrainz: 'Identificación de las canciones: título, artista, álbum y año.',
        lrclib: 'Letras.',
        wikipedia: 'Contexto e historia de las canciones.'
      },
      wikipediaLicense:
        'Los textos de Wikipedia se usan con la licencia Creative Commons Atribución-CompartirIgual 4.0 (CC BY-SA 4.0).',
      // Texto del enlace a la licencia.
      wikipediaLicenseLink: 'Licencia CC BY-SA 4.0'
    },
    lyrics: {
      title: 'Letras',
      notice:
        'Las letras se muestran solo para tu uso personal. No las compartas ni las publiques: sus derechos pertenecen a sus autores.'
    }
  }
} as const
