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
  noteNaming: 'Nombres de las notas'
} as const
