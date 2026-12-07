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
  // Ajustes › IA (H-070). El control del gasto (H-073) irá debajo.
  ai: {
    key: {
      title: 'Clave de la API de Claude',
      intro:
        'Las funciones de IA de Sona usan tu propia clave de la API de Claude. Se guarda cifrada en este equipo y nunca se vuelve a mostrar.',
      // Texto del enlace a la página de claves de la consola.
      consoleLink: 'Crea una clave en la consola de Anthropic',
      statusLabel: 'Estado',
      status: {
        none: 'Sin configurar',
        stored: 'Configurada',
        environment: 'Desde la variable de entorno (desarrollo)'
      },
      statusError: 'No se ha podido comprobar si hay una clave guardada.',
      retryStatus: 'Reintentar',
      fieldLabel: 'Clave de la API',
      // Con una clave ya configurada, el campo sirve para sustituirla.
      replaceLabel: 'Nueva clave de la API',
      fieldDescription: 'Pégala aquí. Sona la prueba antes de guardarla.',
      replaceDescription: 'Sustituye a la clave actual. Sona la prueba antes de guardarla.',
      errors: {
        empty: 'Escribe o pega tu clave de la API.',
        tooLong: 'La clave es demasiado larga. Comprueba que has pegado solo la clave.',
        invalid:
          'La clave de la API no es válida o ha caducado. Comprueba que la has copiado entera o crea otra en la consola de Anthropic.'
      },
      testAndSave: 'Probar y guardar',
      saveWithoutTesting: 'Guardar sin probar',
      test: 'Probar la clave',
      delete: {
        trigger: 'Borrar la clave',
        title: '¿Borrar la clave de la API?',
        description: 'Las funciones de IA se desactivarán hasta que añadas otra clave.',
        confirm: 'Borrar'
      },
      result: {
        // Aviso de éxito (H-070 CA1): "Funciona" va al principio.
        saved: 'Funciona. La clave se ha guardado.',
        tested: 'Funciona. La clave es válida.',
        savedUntested: 'Se ha guardado la clave sin probarla. Pruébala cuando vuelva la conexión.',
        deleted: 'Se ha borrado la clave.',
        deletedEnvironment:
          'Se ha borrado la clave guardada. Sona sigue usando la de la variable de entorno (desarrollo).'
      }
    }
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
