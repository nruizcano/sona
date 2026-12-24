/**
 * Ficha de canción (P3; SONA-35, H-030 y H-031): cabecera, secciones con su
 * procedencia y su estado, y la consulta a las fuentes. Corregir la ficha
 * (SONA-36, H-032): editar, quitar la edición y verificar.
 */
export const song = {
  loadingTitle: 'Cargando canción…',
  loadingSheet: 'Cargando la ficha…',
  close: 'Cerrar ficha',
  /** Al salir de la ficha con una edición a medias (SONA-54). */
  unsaved: {
    title: '¿Salir sin guardar?',
    description: 'Hay cambios sin guardar en esta ficha. Si sales ahora, se perderán.',
    discard: 'Salir sin guardar',
    keep: 'Seguir editando'
  },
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
  // Borrar la canción (SONA-50).
  delete: {
    action: 'Borrar canción',
    title: '¿Borrar «{{title}}»?',
    description:
      'Se borrará la canción con toda su ficha, también lo que hayas escrito tú. No se puede deshacer.',
    withArrangements_one:
      'Se borrarán la canción, toda su ficha y {{count, number}} arreglo. No se puede deshacer.',
    withArrangements_many:
      'Se borrarán la canción, toda su ficha y {{count, number}} de arreglos. No se puede deshacer.',
    withArrangements_other:
      'Se borrarán la canción, toda su ficha y {{count, number}} arreglos. No se puede deshacer.',
    confirm: 'Borrar',
    error: 'No se ha podido borrar la canción.'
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
    headerSaved: 'Datos de la canción guardados.',
    // Generar con IA (SONA-38). Si falla, se anuncia el título del fallo y su motivo.
    aiStarted: {
      chords:
        'La IA está buscando los acordes y el ámbito de la melodía. Puede tardar un par de minutos.',
      context: 'La IA está preparando el contexto. Puede tardar un par de minutos.',
      fill: 'La IA está rellenando la ficha. Puede tardar un par de minutos.',
      facts: 'La IA está buscando los datos que faltan. Puede tardar un par de minutos.'
    },
    aiDone: {
      // Neutro: puede traer solo los acordes o solo el ámbito.
      chords:
        'La IA ha terminado de buscar los acordes y el ámbito de la melodía. Revisa la ficha para ver qué ha encontrado.',
      context: 'Ya está el contexto generado por la IA.',
      fill: 'La IA ha terminado de rellenar la ficha.',
      facts: 'La IA ha terminado de buscar los datos musicales.'
    },
    // Ha terminado, pero no se sabe si bien o mal (la ventana se recargó a mitad).
    aiEnded: 'La IA ha terminado. Revisa la ficha para ver el resultado.',
    sectionMoved: '{{section}}: ahora está en la posición {{position}} de {{total}}.',
    sectionRemoved: '{{section}}: sección quitada.'
  },
  sections: {
    musicalData: 'Datos musicales',
    chords: 'Estructura y acordes',
    range: 'Ámbito de la melodía',
    lyrics: 'Letra',
    context: 'Contexto',
    arrangements: 'Arreglos de esta canción'
  },
  fields: {
    key: 'Tonalidad',
    tempo: 'Tempo',
    timeSignature: 'Compás',
    about: 'De qué trata',
    composition: 'Cómo se compuso',
    trivia: 'Curiosidades'
  },
  empty: {
    field: 'Sin datos.',
    chords: 'Aún no hay secciones ni acordes de esta canción.',
    range: 'Aún no se conoce el ámbito de la melodía.',
    lyrics: 'Aún no hay letra de esta canción.',
    about: 'Aún no hay un texto sobre de qué trata.',
    composition: 'Aún no hay un texto sobre cómo se compuso.',
    trivia: 'Aún no hay curiosidades de esta canción.',
    arrangements: 'Aún no hay arreglos de esta canción.'
  },
  // Una sección cuya fuente aún no ha respondido.
  pending: 'Consultando {{source}}…',
  value: {
    verified: 'Verificado',
    // Valores que no coinciden (H-031 CA2).
    others: 'Otros valores',
    othersHint: 'Las fuentes no coinciden. Se usa el primero; puedes elegir otro.',
    // Acordes y contexto: varios valores que conviven, sin que nadie se contradiga.
    othersHintNeutral: 'Se usa el primero; puedes elegir otro.',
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
      melodyRange: 'Editar ámbito de la melodía',
      lyrics: 'Editar letra',
      chords: 'Editar acordes',
      about: 'Editar «De qué trata»',
      composition: 'Editar «Cómo se compuso»',
      trivia: 'Editar «Curiosidades»'
    },
    addName: {
      key: 'Añadir tonalidad',
      tempo: 'Añadir tempo',
      timeSignature: 'Añadir compás',
      // Visible tal cual (no «Añadir»): en P3 la letra que falta se pega.
      lyrics: 'Pegar la letra',
      // También visible tal cual.
      chords: 'Escribir los acordes',
      melodyRange: 'Escribir el ámbito',
      about: 'Añadir «De qué trata»',
      composition: 'Añadir «Cómo se compuso»',
      trivia: 'Añadir «Curiosidades»'
    },
    save: 'Guardar',
    cancel: 'Cancelar',
    saveError: 'No se ha podido guardar.',
    // Los tres textos de contexto. La etiqueta del campo es el nombre del dato.
    contextText: {
      description: 'Separa los párrafos con una línea en blanco.',
      triviaDescription: 'Escribe cada curiosidad en una línea.',
      errors: {
        required: 'Escribe el texto, o cancela para dejarlo como estaba.',
        tooLong: 'El texto puede tener como mucho {{max}} caracteres. Acórtalo.',
        controlCharacters:
          'Quita los caracteres especiales invisibles del texto (por ejemplo, al pegarlo).'
      }
    },
    // Acordes por secciones (SONA-38, H-033). Los símbolos van tal como se teclean.
    chords: {
      help: 'Separa los compases con una barra (|) y los acordes con espacios. Por ejemplo: | C | Am G | F . . G |',
      helpMore:
        'Un punto (.) alarga el acorde un pulso más. % repite el compás anterior, N.C. es un compás sin acorde y [ | C | G | ] x2 toca dos veces lo que hay entre corchetes.',
      type: 'Tipo de sección',
      otherType: 'Otra',
      key: 'Tonalidad de la sección',
      sameKey: 'La de la canción',
      // La IA puede dar un modo (dórico…) que aquí no se puede elegir.
      unsupportedKey:
        'Ahora es {{key}}, pero aquí solo puedes elegir mayor o menor. Al guardar se usará lo que elijas.',
      progression: 'Acordes',
      progressionHint: 'Déjalo vacío si no los sabes.',
      up: 'Subir',
      down: 'Bajar',
      remove: 'Quitar',
      upName: 'Subir {{section}}',
      downName: 'Bajar {{section}}',
      removeName: 'Quitar {{section}}',
      add: 'Añadir sección',
      maxSections: 'Has llegado al máximo de {{max}} secciones.',
      errors: {
        required:
          'Escribe los acordes o añade más secciones, o cancela para dejarlo todo como estaba.',
        empty: 'Aquí no hay ningún acorde. Escribe alguno o deja el campo vacío.',
        tooLong:
          'Esta sección es demasiado larga (el máximo son {{max, number}} caracteres). Divídela en dos.',
        invalidChord:
          '«{{token}}» no es un acorde que Sona entienda. Revisa cómo está escrito: por ejemplo, Am7, F/A o Bbmaj7.',
        emptyBar:
          'Hay un compás vacío entre dos barras. Escribe su acorde, % para repetir el anterior o N.C. si no lleva acorde.',
        misplacedRepeat: 'El signo % tiene que ir solo en su compás, y no puede ir en el primero.',
        misplacedHold:
          'El punto (.) alarga el acorde anterior, así que el primer compás no puede empezar con él. Escribe antes un acorde.',
        invalidBlock:
          'Revisa los corchetes: cada [ necesita su ], con algún compás dentro y sin otros corchetes en medio.',
        invalidRepeatCount:
          'Después de ] escribe cuántas veces se toca, de x2 a x{{max}}. Por ejemplo: [ | C | G | ] x2'
      }
    },
    // Ámbito de la melodía (SONA-39, H-037). Las notas van en el sistema elegido (la3 o A3).
    melodyRange: {
      help: 'Escribe las notas de la melodía tal como suenan en la tonalidad original, cada una con su número de octava. El do central del piano es {{middleC}}.',
      lowest: 'Nota más grave',
      highest: 'Nota más aguda',
      example: 'Por ejemplo: {{note}}',
      errors: {
        required: 'Escribe esta nota con su número de octava. Por ejemplo: {{example}}.',
        invalid:
          'Sona no entiende esta nota. Escribe su nombre y su número de octava. Por ejemplo: {{example}}.',
        octave: 'Falta el número de octava. Por ejemplo: {{example}}.',
        outOfRange: 'Esta nota no está en el piano. Escribe una entre {{min}} y {{max}}.',
        order:
          'Esta nota está por debajo de la más grave. Comprueba que no estén al revés y que las octavas sean correctas.'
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
    license: 'Texto de Wikipedia bajo licencia {{license}}.',
    // Título de la fuente y su web, para saber adónde lleva el enlace.
    citation: '{{title}} ({{site}})',
    // El texto está en un idioma distinto del de la interfaz (ADR 0012 D9). No se traduce solo.
    generatedIn: {
      es: 'Generado en español. Si lo quieres en el idioma de Sona, vuelve a generar el contexto.',
      'en-GB':
        'Generado en inglés. Si lo quieres en el idioma de Sona, vuelve a generar el contexto.'
    }
  },
  // «Ver en» (SONA-39, H-038): solo cambia cómo se ven los acordes y el ámbito.
  keyView: {
    label: 'Ver en',
    description:
      'Cambia solo cómo ves los acordes y el ámbito de la melodía. Los datos guardados siguen en la tonalidad original.',
    noKey:
      'Para ver los acordes y el ámbito en otra tonalidad, añade antes la tonalidad original en «Datos musicales».',
    unavailable: 'Sin tonalidad original',
    original: 'Original ({{key}})',
    arrangement: '{{name}} ({{key}})',
    arrangementWithoutKey: '{{name}} (sin tonalidad)',
    otherKeys: 'Otras tonalidades',
    transposed: 'Vista en {{view}}; original en {{original}}.',
    differentMode:
      '«{{name}}» está en {{key}} y la canción, en {{original}}. Sona solo transporta de mayor a mayor o de menor a menor, así que ves la tonalidad original.',
    back: 'Volver a la original',
    // Solo se anuncia (lectores de pantalla).
    backToOriginal: 'Vista en la tonalidad original, {{original}}.',
    section: 'Transportado a {{key}}.',
    editingOriginal:
      'Estás viendo la ficha en {{view}}, pero aquí se edita siempre en la tonalidad original, {{original}}.'
  },
  range: {
    realPitch: 'Son las notas que se oyen al cantar la melodía.',
    // Orientativos, no errores (`ficha.md` §6.1).
    hints: {
      title: 'Para tu mano derecha.',
      low: 'La melodía baja de {{note}}, a la zona de la mano izquierda.',
      high: 'La melodía sube por encima de {{note}}; valora tocarla una octava más abajo.',
      wide: 'La melodía abarca más de dos octavas, así que tendrás que desplazar la mano.'
    }
  },
  // Acordes por secciones (H-033).
  chords: {
    list: 'Acordes por secciones',
    unknown: 'Acordes no conocidos.',
    // Hay secciones, pero ninguna tiene acordes: se dice una vez, antes de la lista.
    structureOnly: 'Aún no se conocen los acordes de estas secciones.',
    notTransposed: 'Sona no ha podido transportar estos acordes: los ves en la tonalidad original.',
    // La sección modula: su tonalidad no es la de la canción.
    key: 'Tonalidad de esta sección: {{key}}',
    confidence: {
      high: 'Confianza de la IA: alta',
      medium: 'Confianza de la IA: media',
      low: 'Confianza de la IA: baja'
    },
    // Solo para lectores de pantalla: la progresión, compás a compás.
    spoken: {
      bar: '{{bar}}: {{chords}}.',
      repeat: '{{bar}}: igual que el anterior.',
      block: '{{bars}}, se toca {{times}} veces:',
      blockEnd: 'Fin de la repetición.',
      hold: 'sigue el acorde anterior',
      beats_one: '{{chord}}, {{count}} pulso',
      beats_many: '{{chord}}, {{count}} de pulsos',
      beats_other: '{{chord}}, {{count}} pulsos'
    }
  },
  // Pedir datos a la IA (SONA-38: H-033, H-035, H-022 CA2). Solo en covers y solo si lo pide la autora.
  ai: {
    generate: {
      chords: 'Sugerir acordes con IA',
      context: 'Generar el contexto con IA',
      fill: 'Rellenar la ficha con IA',
      facts: 'Buscar con IA lo que falta'
    },
    regenerate: {
      chords: 'Volver a sugerir los acordes con IA',
      context: 'Volver a generar el contexto con IA'
    },
    // Texto del botón mientras trabaja.
    running: {
      chords: 'Buscando los acordes…',
      context: 'Generando el contexto…',
      fill: 'Rellenando la ficha…',
      facts: 'Buscando lo que falta…'
    },
    hint: {
      chords:
        'La IA busca en internet las secciones de la canción con sus acordes y el ámbito de la melodía, con sus fuentes. Puede equivocarse, sobre todo en cuánto dura cada acorde: compruébalo con tu oído. Cada vez gasta un poco de saldo.',
      context:
        'La IA busca en internet y prepara los tres textos a la vez: de qué trata, cómo se compuso y curiosidades, con sus fuentes. Cada vez gasta un poco de saldo.',
      fill: 'La IA busca la tonalidad, el tempo, el compás, los acordes, el ámbito de la melodía y el contexto, todo a la vez. Cada vez gasta un poco de saldo.'
    },
    // Tonalidad, tempo y compás. `{{fields}}` es una lista de `factNames`: "el tempo y el compás".
    factNames: { key: 'la tonalidad', tempo: 'el tempo', timeSignature: 'el compás' },
    factsHint:
      'La IA busca en internet los datos que faltan: {{fields}}. Los demás no cambian. Cada vez gasta un poco de saldo.',
    factsNotFound:
      'La IA no ha encontrado estos datos: {{fields}}. Puedes volver a intentarlo o escribirlos a mano.',
    // Tras pedir los acordes, lo que no ha aparecido.
    notFound: {
      chords:
        'La IA no ha encontrado los acordes. Puedes volver a intentarlo o escribirlos a mano.',
      melodyRange:
        'La IA no ha encontrado el ámbito de la melodía. Puedes volver a intentarlo o escribirlo a mano.'
    },
    // Tras la pista, si ya hay algún dato.
    keeps:
      'Lo nuevo sustituye a lo anterior de la IA. No cambia nada de lo que tú hayas editado, elegido o verificado.',
    progress: {
      chords:
        'La IA está buscando en internet los acordes y el ámbito de la melodía. Puede tardar un par de minutos; mientras tanto, puedes seguir usando Sona.',
      context:
        'La IA está buscando en internet y preparando los tres textos. Puede tardar un par de minutos; mientras tanto, puedes seguir usando Sona.',
      fill: 'La IA está rellenando la ficha. Puede tardar un par de minutos; mientras tanto, puedes seguir usando Sona.',
      facts:
        'La IA está buscando en internet los datos que faltan. Puede tardar un par de minutos; mientras tanto, puedes seguir usando Sona.',
      // En la sección del ámbito, mientras se piden los acordes.
      range: 'La IA está buscando el ámbito a la vez que los acordes.',
      // En cada sección que se está rellenando.
      section: 'La IA está rellenando la ficha. Estos datos llegarán cuando termine.'
    },
    // En el ámbito vacío: su botón está en la sección de acordes.
    rangeWithChords:
      'La IA lo propone a la vez que los acordes: usa el botón de IA de la sección «Estructura y acordes».',
    // Por qué un botón de IA no se puede usar ahora (además de la clave que falta).
    unavailable: {
      others: 'Podrás rellenar la ficha cuando la IA termine con los acordes o el contexto.',
      paused:
        'La IA está en pausa: has llegado a tu límite mensual de gasto. Puedes cambiarlo en Ajustes › IA.',
      keyUnknown:
        'No se ha podido comprobar si hay una clave de la API de Claude. Sal de la ficha y vuelve a abrirla para intentarlo otra vez.'
    },
    confirm: {
      chords: { title: '¿Sugerir los acordes y el ámbito con IA?', action: 'Sugerir' },
      context: { title: '¿Generar el contexto con IA?', action: 'Generar' },
      fill: { title: '¿Rellenar la ficha con IA?', action: 'Rellenar' },
      facts: { title: '¿Buscar con IA los datos que faltan?', action: 'Buscar' }
    },
    failed: {
      chords: 'No se han podido sugerir los acordes ni el ámbito de la melodía.',
      context: 'No se ha podido generar el contexto.',
      fill: 'No se ha podido rellenar la ficha.',
      facts: 'No se han podido encontrar los datos que faltan.'
    },
    // Suma de todo lo pedido a la IA en esta ficha (ADR 0006 D5).
    cost: 'Coste de IA de esta ficha: ≈ {{amount}} (aprox.)',
    costBelow: 'Coste de IA de esta ficha: menos de {{amount}} (aprox.)'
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
