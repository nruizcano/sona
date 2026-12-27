/**
 * Página de muestra de la interfaz (ADR 0014 D7). Solo se ve en desarrollo,
 * pero sus textos van al catálogo como los demás (ADR 0012).
 */
export const uiCatalog = {
  // Botón del espacio de trabajo para probar el guardado (SONA-61).
  testEdit: 'Subir el tempo (prueba)',
  testNotes: 'Poner notas de ejemplo (prueba)',
  title: 'Página de muestra de la interfaz',
  intro:
    'Solo en desarrollo. Los controles de apariencia cambian esta ventana de forma local: no tocan los ajustes guardados.',
  appearance: {
    title: 'Apariencia (local)',
    contrast: 'Contraste',
    contrastOptions: {
      system: 'Del sistema',
      standard: 'Estándar',
      high: 'Alto'
    },
    textSize: 'Tamaño del texto',
    textWeight: 'Grosor del texto',
    textWeightOptions: {
      normal: 'Normal',
      bold: 'Negrita'
    },
    font: 'Fuente',
    textSpacing: 'Espaciado del texto',
    textSpacingOptions: {
      normal: 'Normal',
      wide: 'Amplio'
    },
    controlSize: 'Tamaño de los controles',
    controlSizeOptions: {
      compact: 'Compacto',
      normal: 'Normal',
      large: 'Grande'
    },
    motion: 'Animaciones',
    motionOptions: {
      system: 'Del sistema',
      reduce: 'Reducidas',
      normal: 'Normales'
    },
    language: 'Idioma de la página'
  },
  themes: {
    light: 'Tema claro',
    dark: 'Tema oscuro'
  },
  buttons: {
    title: 'Botones',
    primary: 'Guardar',
    secondary: 'Cancelar',
    danger: 'Borrar',
    quietDanger: 'Borrar canción',
    quiet: 'Ver detalles',
    disabled: 'No disponible',
    loading: 'Guardando',
    withIcon: 'Exportar',
    ai: 'Generar con IA',
    iconOnly: 'Añadir canción'
  },
  fields: {
    title: 'Campos y selectores',
    name: 'Título del arreglo',
    nameDescription: 'Lo verás en tu librería.',
    nameError: 'El título no puede estar vacío. Escribe al menos un carácter.',
    disabled: 'Campo desactivado',
    select: 'Selector nativo',
    selectCustom: 'Selector con appearance: base-select',
    options: {
      first: 'Primera opción',
      second: 'Segunda opción, con un texto bastante más largo',
      third: 'Tercera opción'
    },
    checkbox: 'Mostrar el cifrado',
    checkboxDescription: 'Encima del pentagrama.',
    checkboxDisabled: 'Casilla desactivada',
    switch: 'Metrónomo',
    switchDescription: 'Se aplica al momento.'
  },
  tabs: {
    title: 'Pestañas',
    label: 'Secciones de la canción',
    profile: 'Ficha',
    score: 'Partitura',
    notes: 'Notas',
    profileText: 'Contenido de la ficha.',
    scoreText: 'Contenido de la partitura.',
    notesText: 'Contenido de las notas.'
  },
  list: {
    title: 'Tarjetas y filas de lista',
    firstSong: 'Una canción con un título largo para ver cómo parte la línea',
    secondSong: 'Otra canción',
    meta: 'Editado hace 2 días',
    delete: 'Borrar',
    deleteTitle: '¿Borrar el arreglo?',
    deleteDescription: 'Se borrará con sus tomas. No se puede deshacer.',
    deleteConfirm: 'Borrar arreglo'
  },
  alerts: {
    title: 'Avisos',
    danger: 'No se ha podido guardar. Vuelve a intentarlo.',
    warning: 'El piano no está conectado.',
    success: 'Guardado.',
    info: 'La IA está en pausa hasta el mes que viene.',
    retry: 'Reintentar'
  },
  dialogs: {
    title: 'Diálogos',
    open: 'Abrir diálogo',
    dialogTitle: 'Detalles de la toma',
    dialogText: 'Un diálogo normal: Escape lo cierra y el foco vuelve al botón.',
    confirmOpen: 'Generar ficha',
    confirmTitle: '¿Generar la ficha con IA?',
    confirmDescription: 'Costará unos 0,15 USD (0,14 €). El foco empieza en Cancelar.',
    confirmAction: 'Generar'
  },
  provenance: {
    title: 'Etiquetas de procedencia'
  },
  effects: {
    title: 'Efectos de luz',
    text: 'Decorativos: desaparecen con alto contraste y con los temas de contraste de Windows.',
    hover: 'Pasa el ratón por el botón principal para ver su resplandor.'
  },
  score: {
    title: 'Colores de la partitura',
    ink: 'Tinta',
    inkMuted: 'Tinta atenuada (voz no activa)',
    noteActive: 'Nota que suena',
    cursor: 'Cursor',
    selection: 'Selección (caja de fondo)',
    draft: 'Borrador en vista previa'
  },
  scoreSample: {
    title: 'Partitura de muestra',
    link: 'Abrir la partitura de muestra',
    intro:
      'Solo en desarrollo. Casos difíciles dibujados con el motor de Sona. Haz clic en una nota para ver cuál reconoce.',
    selected: 'Nota reconocida: {{noteId}}',
    noSelection: 'Ninguna nota seleccionada',
    ballad: {
      title: 'Ocho compases con dos voces por mano',
      text: 'Barras por voz, puntillos, alteraciones y ligaduras que cruzan la barra y el final de línea.'
    },
    preview: {
      title: 'Borrador en vista previa',
      text: 'La misma partitura, con un borrador en lugar del compás 3.'
    },
    second: {
      title: 'Notas vecinas a la vez',
      text: 'La nota de la voz 2 se aparta a la derecha.'
    },
    unison: {
      title: 'La misma nota en las dos voces',
      text: 'Compás 1: una sola cabeza con dos plicas. Compás 2: figuras distintas, dos cabezas juntas.'
    },
    rests: {
      title: 'Silencios de cada voz',
      text: 'Los de la voz 1, arriba; los de la voz 2, abajo, también debajo de notas agudas.'
    },
    hiddenRest: {
      title: 'Silencios ocultos',
      text: 'Los dos compases suenan igual. En el segundo, los silencios de la voz 2 están ocultos.'
    },
    sharedRests: {
      title: 'Silencios compartidos y voz 1 vacía',
      text: 'Compás 1: si las dos voces callan a la vez, un solo silencio centrado. Compás 2: el silencio de la voz 1 queda arriba.'
    },
    dots: {
      title: 'Puntillos',
      text: 'El de la voz 2 baja al espacio de abajo. Compás 2: los puntillos quedan a la derecha de las dos cabezas.'
    },
    chordTie: {
      title: 'Ligaduras',
      text: 'Compás 1: solo una nota del acorde está ligada. Compás 2: cada voz curva hacia su lado.'
    },
    triplet: {
      title: 'Tresillos importados',
      text: 'De corcheas y de negras en la voz 1, con la voz 2 debajo.'
    },
    changes: {
      title: 'Anacrusa y cambios',
      text: 'Empieza con una anacrusa en 6/8 y cambian la armadura, el compás y el tempo. Los silencios de compás van centrados.'
    },
    extremes: {
      title: 'Notas muy agudas y muy graves',
      text: 'Los pentagramas se separan para que nada se corte ni se pise.'
    },
    long: {
      title: 'Partitura larga',
      text: '{{count, number}} compases. Solo se dibujan las líneas que se ven, una por encima y otra por debajo.'
    },
    times: {
      title: 'Tiempos',
      text: 'Con una partitura de {{count, number}} compases. La ventana se para un momento mientras mide.',
      measure: 'Medir tiempos',
      layoutCold: 'Repartir todos los compases: {{ms}} ms (objetivo: menos de 300)',
      layoutCached: 'Repartir otra vez al cambiar el ancho: {{ms}} ms',
      drawAll: 'Dibujar la partitura entera: {{ms}} ms',
      drawSystem: 'Redibujar una línea: {{ms}} ms (objetivo: menos de 16)'
    }
  },
  loaders: {
    title: 'Indicadores de carga con luz',
    text: 'Decorativos: van siempre junto a un texto. Con movimiento reducido o alto contraste no se muestran y queda solo el texto.',
    wave: 'Ola de halos',
    wheel: 'Rueda de halos',
    ring: 'Anillo de luz',
    line: 'Línea de luz',
    use: {
      wave: 'Para pantallas o zonas grandes: búsqueda, fuentes y rellenar la ficha.',
      wheel: 'Para cajas pequeñas: acordes y contexto con IA.',
      ring: 'Mientras se guarda la partitura, en pequeño.',
      line: 'Guardada para otros sitios. Sin usar todavía.'
    }
  },
  stage: {
    title: 'Escenario: cascada y teclado',
    text: 'Siempre oscuro, también en el tema claro. Primero, los colores; debajo, la cascada en marcha.',
    noHand: 'sin mano',
    keys: 'Teclas pulsadas (con la marca inferior en tinta)',
    keyboard: 'Teclado (el de Ajustes › Piano): MI rayada, MD sólida y sin mano',
    glows: 'Halos de la cascada mágica, del grave al agudo'
  },
  waterfall: {
    title: 'Cascada en marcha',
    text: 'Se mueve hasta que vuelvas a pulsar el botón. Para ir a 60 imágenes por segundo, cada una tiene que dibujarse en menos de 16,7 ms.',
    demos: {
      up: 'Notas que suben',
      magic: 'Mágica',
      magicFast: 'Mágica, notas muy rápidas',
      down: 'Notas que caen',
      full: 'Todo el teclado sonando'
    },
    times: 'Dibujar cada imagen: {{median}} ms lo normal, {{worst}} ms la más lenta.'
  },
  contrast: {
    title: 'Contrastes de los tokens',
    caption: 'Pares de tokens.css en los cuatro juegos, calculados en vivo (ADR 0014 D9).',
    onlyFailing: 'Mostrar solo los que no cumplen',
    set: 'Juego',
    pair: 'Par',
    ratio: 'Contraste',
    required: 'Mínimo',
    result: 'Resultado',
    passes: 'Cumple',
    fails: 'No cumple',
    sets: {
      light: 'Claro',
      dark: 'Oscuro',
      highLight: 'Claro, alto contraste',
      highDark: 'Oscuro, alto contraste'
    }
  },
  checks: {
    title: 'Comprobaciones a mano (ADR 0014, paso 8)',
    intro: 'Pruébalas en la app con npm run dev y anota el resultado en la ADR 0014.',
    baseSelect: {
      title: 'Selector con appearance: base-select',
      text: 'Abre el selector de abajo: la lista debe usar los colores y bordes de Sona y funcionar con el teclado y el Narrador.',
      supported: 'El navegador dice que lo admite: {{value}}'
    },
    localFont: {
      title: 'local() con la CSP',
      text: 'La familia Sona Accidentals sale de Segoe UI Symbol con local(). Si la CSP la bloquea, aparecerá un aviso en la consola de DevTools.',
      loaded: 'Caras cargadas de Sona Accidentals: {{count, number}}',
      violations: 'Avisos de la CSP desde que abriste esta página: {{count, number}}'
    },
    boldSymbol: {
      title: 'Segoe UI Symbol en negrita',
      text: 'Segoe UI Symbol solo tiene Regular: en negrita, Chromium la engruesa. Compara las dos líneas y decide si se ve bien.',
      normal: 'Normal:',
      bold: 'Negrita:'
    },
    windowsTextSize: {
      title: 'Tamaño del texto de Windows',
      text: 'Configuración → Accesibilidad → Tamaño del texto, por ejemplo al 150 %. Vuelve a abrir la app y mira si cambia el tamaño de letra de la raíz.',
      rootFontSize: 'Tamaño de letra de la raíz: {{value}}',
      pixelRatio: 'Escala de la pantalla (devicePixelRatio): {{value}}'
    },
    yes: 'sí',
    no: 'no'
  }
} as const
