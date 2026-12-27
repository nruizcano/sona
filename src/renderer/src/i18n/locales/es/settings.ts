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
    backups: 'Copias de seguridad',
    about: 'Acerca de'
  },
  // Ajustes › Piano (H-071, SONA-32).
  piano: {
    device: 'Piano',
    connectHint: 'Conecta el piano por USB y enciéndelo. Sona lo detecta sin reiniciar.',
    // Selector cuando hay varias entradas MIDI conectadas (CA1).
    select: {
      label: 'Piano que usa Sona',
      description:
        'Hay varios dispositivos MIDI conectados: elige tu piano. Sona lo recordará la próxima vez que la abras.',
      // Aviso si no se ha podido guardar la elección (SONA-48): se usa igual en esta sesión.
      saveFailed:
        'Sona usará este piano ahora, pero no ha podido guardar la elección: la próxima vez que la abras quizá use otro.'
    },
    // Sin Web MIDI, sin permiso o con un fallo al acceder.
    unavailable: {
      unsupported:
        'Este entorno no ofrece Web MIDI, así que Sona no puede escuchar el piano. Abre Sona como aplicación de escritorio.',
      denied:
        'Sona no tiene permiso para usar MIDI. Cierra Sona y vuelve a abrirla; si sigue igual, es un fallo de Sona.',
      error:
        'Sona no ha podido acceder al MIDI. Cierra Sona y vuelve a abrirla; si sigue igual, es un fallo de Sona.'
    },
    // Consejos cuando no se detecta el piano (CA3).
    tips: {
      title: 'Si Sona no encuentra tu piano',
      cable:
        'Comprueba que el cable USB está bien enchufado al ordenador y al puerto para ordenador del piano (en el FP-30X, «USB Computer»), no al de memorias USB.',
      power:
        'Enciende el piano. Si ya estaba encendido, apágalo y vuelve a encenderlo con el cable conectado.',
      otherApp:
        'Cierra otras apps que puedan estar usando el piano, como un DAW u otro programa de música: en Windows, a veces solo una app a la vez puede usarlo.',
      port: 'Prueba con otro puerto USB del ordenador o con otro cable: algunos cables solo cargan y no transmiten datos.'
    },
    // Prueba del piano (CA2).
    test: {
      title: 'Prueba del piano',
      intro: 'Toca cualquier tecla: se iluminará en este teclado.',
      // Nombre accesible fijo del teclado dibujado.
      keyboardLabel: 'Teclado de piano de 88 teclas. Se iluminan las teclas que suenan.',
      idle: 'Toca una tecla para probar.',
      // {{note}}: nota ya formateada ("Do♯4"; para el lector de pantalla, "do sostenido 4").
      received: 'Recibido: {{note}}',
      // {{pedal}}: "Pedal de resonancia".
      pedalDown: '{{pedal}}: pisado',
      pedalUp: '{{pedal}}: sin pisar',
      // {{middleC}}: el do central ya formateado ("Do4" o "C4").
      middleC:
        'El do central se muestra como {{middleC}}. Algunas apps lo llaman C3: es solo el nombre, la nota es la misma.',
      troubleshoot: '¿No se iluminan las teclas?'
    }
  },
  // Ajustes › IA: clave (H-070) y control del gasto (H-073).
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
    },
    // Control del gasto (H-073, SONA-31; ADR 0006 D2, D7, D8 y D9). Importes en euros.
    spend: {
      title: 'Control del gasto',
      intro:
        'Sona calcula lo que gasta en IA a partir de cada respuesta de Claude. Es una estimación: la factura real está en la consola de Anthropic.',
      // Recordatorio de H-073 CA5.
      account:
        'Tu cuenta de Anthropic es individual y de recarga manual: Sona no puede ver tu saldo ni recargarlo. Si se agota, la IA se pausa hasta que recargues créditos en la consola; el resto de Sona sigue funcionando.',
      consoleLink: 'Ver el gasto real y recargar en la consola de Anthropic',
      month: 'Gasto estimado este mes',
      limit: 'Límite mensual',
      noLimit: 'Sin límite',
      balance: 'Saldo estimado',
      // {{amount}}: importe ya formateado ("1,20 €").
      approx: '{{amount}} (aprox.)',
      fx: 'Tipo de cambio',
      // {{rate}}: "1,0801 USD"; {{source}}: una de las de fxSource.
      fxValue: '1 € = {{rate}} ({{source}})',
      fxSource: {
        // {{date}}: fecha numérica ("04/12/2026").
        ECB: 'BCE, {{date}}',
        ECBNoDate: 'BCE',
        manual: 'manual, {{date}}',
        manualNoDate: 'manual',
        default: 'aproximado; no se ha podido consultar el BCE'
      },
      loadError: 'No se ha podido leer el gasto de IA.',
      settingsError: 'No se han podido leer los ajustes del gasto de IA.',
      retry: 'Reintentar',
      lowBalance:
        'Te queda poco saldo según la estimación. Recarga créditos en la consola de Anthropic antes de que se agote.',
      limitField: {
        label: 'Límite mensual (€)',
        description:
          'Opcional. Déjalo vacío para no tener límite. Al llegar a él, la IA se pausa hasta el mes que viene y el resto de Sona sigue funcionando.',
        save: 'Guardar el límite',
        // {{amount}}: límite en euros.
        saved: 'Límite guardado: {{amount}} al mes.',
        removed: 'Límite quitado. La IA no tiene límite mensual.',
        errors: {
          invalid:
            'Escribe una cantidad en euros, por ejemplo 5 o 7,50, o deja el campo vacío para no tener límite.',
          notPositive:
            'El límite tiene que ser mayor que 0 €. Para no tener límite, deja el campo vacío.',
          tooLarge: 'Es una cantidad demasiado grande. Comprueba que la has escrito bien.'
        }
      },
      warn: {
        label: 'Avisar antes de las acciones caras',
        // {{thresholdUsd}}: umbral en dólares ("0,05 USD"); {{thresholdEur}}: su equivalente ("0,05 €").
        description:
          'Antes de una acción que cueste {{thresholdUsd}} (unos {{thresholdEur}}) o más, o que busque en internet, Sona te dice el coste aproximado en euros y te pregunta si quieres seguir.',
        // Mientras no se conoce el equivalente en euros (el gasto aún no ha cargado o ha fallado).
        descriptionUsdOnly:
          'Antes de una acción que cueste {{thresholdUsd}} o más, o que busque en internet, Sona te dice el coste aproximado en euros y te pregunta si quieres seguir.'
      },
      creditField: {
        label: 'Saldo que has cargado (USD)',
        description:
          'Opcional. Lo que has cargado en tu cuenta de Anthropic, en dólares, como aparece en la consola. Sona le resta lo que gaste desde ahora para estimar tu saldo.',
        // Con un saldo ya indicado. {{date}}: fecha en que se indicó ("7 dic 2026").
        descriptionSince:
          'Opcional. Lo que has cargado en tu cuenta de Anthropic, en dólares, como aparece en la consola. Indicado el {{date}}: Sona le resta lo que ha gastado desde entonces para estimar tu saldo.',
        save: 'Guardar el saldo',
        saved: 'Saldo cargado guardado: {{amount}}.',
        removed: 'Se ha quitado el saldo cargado.',
        errors: {
          invalid:
            'Escribe una cantidad en dólares, por ejemplo 10 o 12,50, o deja el campo vacío.',
          tooLarge: 'Es una cantidad demasiado grande. Comprueba que la has escrito bien.'
        }
      },
      fxField: {
        label: 'Tipo de cambio manual (USD por 1 €)',
        description:
          'Opcional. Déjalo vacío para usar el del Banco Central Europeo, que Sona consulta como mucho una vez al día.',
        save: 'Guardar el tipo de cambio',
        // {{rate}}: "1,0801 USD".
        saved: 'Tipo de cambio guardado: 1 € = {{rate}}.',
        removed: 'Se usará el tipo de cambio del BCE.',
        errors: {
          invalid: 'Escribe un número, por ejemplo 1,08, o deja el campo vacío.',
          // {{min}} y {{max}}: límites del rango ("0,5" y "3").
          outOfRange:
            'Tiene que estar entre {{min}} y {{max}}. Comprueba que has escrito los dólares que vale 1 €.'
        }
      }
    }
  },
  // Ajustes › Apariencia y accesibilidad (ADR 0014 D5 y D6). Cada cambio se aplica y se guarda al momento.
  appearance: {
    intro: 'Los cambios se ven y se guardan al momento.',
    // Aviso educado (solo para lectores de pantalla) tras guardar un cambio.
    saved: 'Cambios guardados.',
    groups: {
      theme: 'Tema y contraste',
      text: 'Texto',
      controls: 'Controles y animaciones'
    },
    theme: 'Tema',
    themeDescription: '«Del sistema» sigue el modo de color de Windows.',
    themeOptions: {
      system: 'Del sistema',
      light: 'Claro',
      dark: 'Oscuro'
    },
    contrast: 'Alto contraste',
    contrastDescription:
      'Refuerza el contraste del texto y los bordes de los controles, en el tema claro y en el oscuro. «Del sistema» lo activa cuando Windows pide más contraste.',
    contrastOptions: {
      system: 'Del sistema',
      high: 'Activado',
      standard: 'Desactivado'
    },
    textSize: 'Tamaño del texto',
    textSizeDescription:
      'Toda la interfaz crece con el texto, salvo la partitura, que tiene su propio zoom.',
    textWeight: 'Grosor del texto',
    textWeightOptions: {
      normal: 'Normal',
      bold: 'Negrita'
    },
    font: 'Fuente',
    fontDescription: 'Elige la que te resulte más cómoda de leer. La partitura no cambia.',
    textSpacing: 'Espaciado del texto',
    textSpacingDescription:
      '«Amplio» deja más espacio entre líneas, letras, palabras y párrafos. La partitura no cambia.',
    textSpacingOptions: {
      normal: 'Normal',
      wide: 'Amplio'
    },
    controlSize: 'Tamaño de los controles',
    controlSizeDescription: 'Botones, campos, selectores, casillas y pestañas.',
    controlSizeOptions: {
      compact: 'Compactos',
      normal: 'Normales',
      large: 'Grandes'
    },
    motion: 'Animaciones',
    motionDescription: '«Del sistema» sigue a Efectos de animación de Windows.',
    motionOptions: {
      system: 'Del sistema',
      reduce: 'Reducidas',
      normal: 'Normales'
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
  // Ajustes › Copias de seguridad (SONA-41; textos de la ADR 0017 D6).
  backups: {
    help: 'Se guardan las 3 copias semanales y las 3 de actualización más recientes. Las guardadas aparte no se borran nunca.',
    listTitle: 'Copias disponibles',
    empty:
      'Aún no hay copias. Sona hace una copia cada semana al abrirse y otra antes de cada actualización.',
    loadError: 'No se ha podido leer la lista de copias.',
    retry: 'Reintentar',
    openFolder: 'Abrir la carpeta de copias',
    kinds: {
      periodic: 'Semanal',
      migration: 'Antes de actualizar',
      previous: 'Guardada aparte'
    },
    // {{version}}: versión de Sona que hizo la copia ("0.4.0").
    version: 'Sona {{version}}',
    // Datos de cada copia, separados por " · ". {{kind}}: uno de kinds; {{version}}: el de version; {{size}}: "12,3 MB".
    details: '{{kind}} · {{version}} · {{size}}',
    notRestorable: 'De una versión más nueva de Sona',
    // Texto visible del botón de cada copia; el nombre accesible es restoreName.
    restore: 'Restaurar…',
    // {{date}}: fecha y hora de la copia ("7 dic 2026, 10:15").
    restoreName: 'Restaurar la copia del {{date}}',
    confirm: {
      title: '¿Restaurar la copia del {{date}}?',
      description:
        'Sona se reiniciará. Se perderán los cambios posteriores a esa fecha, pero tu base de datos actual se guardará aparte en la carpeta de copias, por si la necesitas.',
      confirm: 'Restaurar y reiniciar'
    },
    restarting: 'Reiniciando Sona…'
  },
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
    // Tipos de letra de la partitura (SONA-60).
    fonts: {
      title: 'Fuentes musicales',
      notice:
        'Las partituras usan Bravura y Academico, de Steinberg Media Technologies GmbH, con la licencia SIL Open Font License 1.1.',
      license: 'Licencia SIL Open Font License 1.1'
    },
    // Grabaciones con las que se reproduce la partitura (SONA-68).
    piano: {
      title: 'Sonido de piano',
      notice:
        'La reproducción usa Salamander Grand Piano, de Alexander Holm, con la licencia Creative Commons Atribución 3.0 (CC BY 3.0). Sona usa solo una parte de las grabaciones, en formato comprimido.',
      license: 'Licencia CC BY 3.0'
    },
    lyrics: {
      title: 'Letras',
      notice:
        'Las letras se muestran solo para tu uso personal. No las compartas ni las publiques: sus derechos pertenecen a sus autores.'
    }
  }
} as const
