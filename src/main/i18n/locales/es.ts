/**
 * Textos que muestra `main` en español (ADR 0012 D5 y D6): títulos y botones de
 * diálogos nativos, nombres de filtros de ficheros, `showMessageBox`,
 * notificaciones y etiquetas de menús. Es el catálogo de referencia
 * (`SOURCE_LOCALE`): se escribe primero y `en-GB` se compara con él.
 *
 * Claves en inglés y en `camelCase`, agrupadas por área (`storage`, y más
 * adelante `dialogs`, `menu`…), con el mismo texto en `en-GB.ts`.
 *
 * - `storage`: diálogos nativos cuando la base de datos no está disponible al
 *   arrancar (ADR 0013 D5), y aviso tras aplicar una restauración pedida
 *   desde Ajustes (ADR 0017 D3).
 *
 * Los textos de la interfaz **no** van aquí: viven en el renderer.
 */
export const es = {
  main: {
    storage: {
      title: 'Sona',
      code: 'Código: {{code}}',
      locked: {
        message: 'Otro programa está usando la base de datos de Sona.',
        detail: 'Puede que la tengas abierta en un visor de SQLite. Ciérralo y pulsa Reintentar.'
      },
      inaccessible: {
        message: 'Sona no puede leer ni escribir su base de datos.',
        detail: 'Comprueba que la carpeta de datos existe y que el antivirus no la bloquea.'
      },
      diskFull: {
        message: 'No hay espacio suficiente en el disco.',
        detail: 'Sona necesita al menos {{required}} libres. Libera espacio y pulsa Reintentar.'
      },
      corrupt: {
        message: 'La base de datos de Sona está dañada.',
        detailWithBackup:
          'Puedes restaurar la copia de seguridad más reciente ({{date}}). Se perderán los cambios posteriores y el fichero dañado se guardará aparte.',
        detailNoBackup:
          'No hay copias de seguridad. Puedes empezar con una base de datos vacía; el fichero dañado se guardará aparte por si se puede recuperar.'
      },
      missing: {
        message: 'No se encuentra la base de datos de Sona.',
        detailWithBackup:
          'Puede que se haya movido o borrado, o que el antivirus la haya puesto en cuarentena. Si la recuperas, déjala en la carpeta de datos con el nombre sona.db y pulsa Reintentar. También puedes restaurar la copia de seguridad más reciente ({{date}}) o empezar con una base de datos vacía.',
        detailNoBackup:
          'Puede que se haya movido o borrado, o que el antivirus la haya puesto en cuarentena. Si la recuperas, déjala en la carpeta de datos con el nombre sona.db y pulsa Reintentar. También puedes empezar con una base de datos vacía.'
      },
      newerVersion: {
        message: 'Esta base de datos es de una versión más reciente de Sona.',
        detail: 'Instala la última versión de Sona para abrirla. Tus datos no se han modificado.'
      },
      backupFailed: {
        message:
          'No se ha podido hacer la copia de seguridad antes de actualizar la base de datos.',
        detail: 'Para no poner en riesgo tus datos, Sona no la ha actualizado.'
      },
      migrationFailed: {
        message: 'No se ha podido actualizar la base de datos a esta versión de Sona.',
        detail:
          'Tus datos no han cambiado: la actualización se ha deshecho. Hay una copia de seguridad en la carpeta de datos.'
      },
      unknown: {
        message: 'Sona no ha podido abrir su base de datos.'
      },
      restoreConfirm: {
        message: '¿Restaurar la copia del {{date}}?',
        detail: 'Se perderán los cambios posteriores. El fichero dañado se guardará aparte.'
      },
      chooseBackup: {
        message: '¿Qué copia de seguridad quieres restaurar?'
      },
      restoreDone: {
        message: 'Se ha restaurado la copia del {{date}}.',
        detail:
          'Tu base de datos anterior se ha guardado en la carpeta de copias (backups\\previous).'
      },
      restoreFailed: {
        message: 'No se ha podido restaurar la copia.',
        detail: 'Sona sigue con la base de datos que tenías; no se ha cambiado nada.'
      },
      startEmptyConfirm: {
        message: '¿Empezar con una base de datos vacía?',
        detail:
          'El fichero dañado se guardará en la carpeta de copias por si se puede recuperar. Empezarás sin canciones ni arreglos.',
        detailMissing: 'Empezarás sin canciones ni arreglos.',
        backupsKept:
          'Las copias de seguridad que hay se guardarán aparte, en backups\\previous, y no se borrarán.'
      },
      button: {
        retry: 'Reintentar',
        openFolder: 'Abrir la carpeta de datos',
        quit: 'Salir',
        restore: 'Restaurar copia…',
        restoreConfirm: 'Restaurar',
        chooseOther: 'Elegir otra…',
        startEmpty: 'Empezar con una base de datos vacía…',
        startEmptyConfirm: 'Empezar de cero',
        cancel: 'Cancelar',
        ok: 'Aceptar'
      }
    }
  }
} as const
