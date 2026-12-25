/** Armazón de la app: barra lateral, estado del piano y pantallas de fallo (SONA-23). */
export const shell = {
  nav: {
    label: 'Principal',
    home: 'Inicio',
    library: 'Mi librería',
    newSong: 'Nueva',
    settings: 'Ajustes',
    // En el espacio de trabajo, para dejarle más sitio.
    fold: 'Plegar la barra lateral',
    unfold: 'Desplegar la barra lateral',
    // Solo en desarrollo (ADR 0014 D7).
    uiCatalog: 'Página de muestra (desarrollo)'
  },
  midi: {
    // Rótulo del estado del piano en la barra lateral.
    label: 'Piano MIDI',
    pending: 'Buscando…',
    notConnected: 'No conectado',
    unsupported: 'Web MIDI no disponible',
    denied: 'Permiso de MIDI denegado',
    error: 'No se puede acceder al MIDI',
    // Nombre accesible del enlace con la barra plegada: "Piano MIDI: FP-30X".
    linkLabel: 'Piano MIDI: {{status}}',
    // Anuncios para lectores de pantalla al conectar o desconectar.
    connected: 'Piano conectado: {{name}}',
    disconnected: 'Piano desconectado: {{name}}'
  },
  notFound: {
    title: 'No se ha encontrado esta pantalla',
    text: 'Puede que el enlace sea antiguo o que se haya borrado lo que buscabas.',
    backToLibrary: 'Ir a Mi librería'
  },
  error: {
    title: 'Algo ha fallado',
    text: 'No se ha podido mostrar esta pantalla. Vuelve a intentarlo desde Mi librería.',
    backToLibrary: 'Ir a Mi librería'
  }
} as const
