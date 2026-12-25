/**
 * Mensajes de error de la interfaz (ADR 0008 D7, ADR 0012 D12 punto 3). Una
 * clave por código de `IPC_ERROR_CODES`; `INVALID_INPUT` e `INTERNAL` usan
 * `generic` (son bugs). Los textos de la IA son los de la ADR 0006 D1.
 * Las cantidades llegan ya formateadas con `useFormatters()` (`{{limit}}` =
 * "5,00 €"), siempre en euros en los importes de la IA (ADR 0006 D8).
 */
export const errors = {
  generic: 'Algo ha fallado. Vuelve a intentarlo.',
  codes: {
    NOT_FOUND: 'No se ha encontrado. Puede que se haya borrado.',
    CONFLICT: 'Esto ha cambiado mientras lo editabas. Se recargará la última versión guardada.',
    CANCELLED: 'Operación cancelada.',
    NO_API_KEY: 'Para usar la IA, añade tu clave de la API de Anthropic en Ajustes.',
    INVALID_API_KEY: 'La clave de la API no es válida o ha caducado.',
    // {{estimate}}: peor caso de la acción; {{month}}: gasto del mes. Todo en euros.
    BUDGET_EXCEEDED:
      'Esta acción (hasta {{estimate}}, aprox.) superaría tu límite mensual de gasto en IA ({{limit}}). Este mes llevas {{month}}. Sube el límite en Ajustes o espera al mes que viene; el resto de Sona sigue funcionando.',
    CONFIRMATION_REQUIRED:
      'Esta acción costará unos {{typical}} (como mucho {{worstCase}}), aprox. ¿Quieres continuar?',
    CREDIT_EXHAUSTED:
      'Tu cuenta de Anthropic se ha quedado sin saldo. Recarga créditos en la consola de Anthropic y vuelve a intentarlo. Mientras tanto, la IA está en pausa; el resto de Sona sigue funcionando.',
    PROVIDER_LIMIT: 'Has llegado al límite de gasto que fijaste en la consola de Anthropic.',
    // IA en la ficha (SONA-38). Las tres primeras se han cobrado y no cambian lo guardado: se dice.
    AI_SONG_UNKNOWN:
      'La IA no conoce esta canción lo suficiente para darte datos fiables. Comprueba que el título y el artista estén bien escritos, o escribe los datos a mano. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.',
    AI_NO_SOURCES:
      'La IA no ha encontrado fuentes que respalden lo que ha escrito, así que no se ha guardado. Puedes volver a intentarlo o escribirlo a mano. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.',
    AI_RESPONSE_UNUSABLE: {
      refused:
        'La IA no ha querido responder a esta petición, y si la repites lo más probable es que pase lo mismo. Puedes escribir los datos a mano. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.',
      cut: 'La respuesta de la IA era demasiado larga y ha llegado cortada, así que no se ha guardado. Puedes volver a intentarlo o escribir los datos a mano. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.',
      unfinished:
        'La IA no ha terminado de buscar, así que no se ha guardado nada. Puedes volver a intentarlo dentro de un rato. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.',
      unreadable:
        'La IA ha respondido de una forma que Sona no entiende, así que no se ha guardado nada. Puedes volver a intentarlo o escribir los datos a mano. Esta consulta sí ha gastado un poco de saldo; lo que ya tenías no ha cambiado.'
    },
    AI_NOT_APPLICABLE:
      'La IA no puede hacer esto en esta canción. Puedes escribir los datos a mano.',
    ENCRYPTION_UNAVAILABLE:
      'El cifrado de Windows no está disponible, así que Sona no puede guardar ni leer tu clave de forma segura. Reinicia Sona y vuelve a intentarlo.',
    NETWORK_ERROR:
      'No se ha podido conectar. Comprueba tu conexión a internet y vuelve a intentarlo.',
    SERVICE_UNAVAILABLE:
      'El servicio no está disponible ahora mismo. Vuelve a intentarlo dentro de unos minutos.',
    RATE_LIMITED:
      'El servicio está saturado o ha recibido demasiadas peticiones. Espera un momento y vuelve a intentarlo.',
    // Canciones (H-020 CA3): la pantalla ofrece abrir su ficha.
    SONG_ALREADY_EXISTS: 'Esta canción ya está en tu librería, así que no se ha creado otra.',
    // Partitura de un arreglo que no se puede abrir (SONA-60). No se modifica.
    SCORE_NEWER_VERSION:
      'Este arreglo se guardó con una versión más nueva de Sona. Actualiza Sona para abrirlo.',
    SCORE_UNREADABLE:
      'La partitura guardada está dañada y Sona no puede abrirla. No se ha cambiado nada: puedes restaurar una copia de seguridad en Ajustes.',
    // Copias de seguridad (ADR 0017).
    BACKUP_INVALID:
      'Esta copia está dañada o no es una copia de Sona, así que no se puede restaurar. Prueba con otra.',
    BACKUP_NEWER_VERSION:
      'Esta copia es de una versión más nueva de Sona y esta versión no sabe usarla. Actualiza Sona o elige otra copia.',
    // {{required}}: espacio que hace falta, ya formateado ("120 MB").
    DISK_FULL:
      'No hay espacio suficiente en el disco. Libera al menos {{required}} y vuelve a intentarlo.',
    FILE_ACCESS_DENIED:
      'Sona no ha podido acceder a los ficheros de las copias. Puede que otro programa los esté usando: ciérralo y vuelve a intentarlo.',
    OPEN_FOLDER_FAILED: 'No se ha podido abrir la carpeta de copias.',
    RESTORE_ALREADY_PENDING:
      'Ya se está restaurando una copia. Sona se reiniciará en unos segundos.'
  },
  actions: {
    openSettings: 'Ir a Ajustes',
    confirm: 'Continuar',
    openAnthropicConsole: 'Abrir consola',
    retry: 'Reintentar'
  }
} as const
