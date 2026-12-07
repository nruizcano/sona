/** Textos comunes de la interfaz (ADR 0012 D5). Catálogo de referencia. */
export const common = {
  version: 'Versión',
  // Nombre técnico de la API del navegador: igual en los dos idiomas.
  webMidi: 'Web MIDI',
  midiAvailable: 'disponible',
  midiUnavailable: 'no disponible',
  loading: 'Cargando…',
  // Junto a una función de IA desactivada porque no hay clave (H-070 CA3).
  aiKeyRequired: {
    text: 'Para usar la IA, añade tu clave de la API de Claude en Ajustes.',
    link: 'Ir a Ajustes › IA'
  }
} as const
