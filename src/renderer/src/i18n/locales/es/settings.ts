/** Pantalla de Ajustes (ADR 0012 D12 punto 5). */
export const settings = {
  title: 'Ajustes',
  language: 'Idioma',
  // {{language}}: nombre del idioma que resulta del sistema, en el idioma de la interfaz.
  systemLanguage: 'Idioma del sistema ({{language}})',
  languageNames: {
    es: 'español',
    enGB: 'inglés (Reino Unido)'
  },
  noteNaming: 'Nombres de las notas'
} as const
