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
  },
  // IA en pausa (H-073 CA4; ADR 0006 D1). Junto a las funciones de IA y en Ajustes › IA.
  aiPaused: {
    title: 'IA en pausa.',
    // {{limit}}: límite mensual en euros ("5,00 €").
    budget:
      'Has llegado a tu límite mensual de gasto en IA ({{limit}}). Se reanudará el mes que viene o cuando subas el límite. El resto de Sona sigue funcionando.',
    credit:
      'Tu cuenta de Anthropic se ha quedado sin saldo. Recarga créditos en la consola de Anthropic y la IA se reanudará en el siguiente intento. El resto de Sona sigue funcionando.',
    settingsLink: 'Ir a Ajustes › IA',
    consoleLink: 'Recargar en la consola de Anthropic'
  },
  // Aviso antes de una acción cara de IA (H-073 CA3; ADR 0006 D3 y D4).
  expensiveAction: {
    // {{typical}} y {{worstCase}}: importes en euros ("0,14 €").
    description:
      'Costará unos {{typical}} (como mucho {{worstCase}}), aprox. Se paga con el saldo de tu cuenta de Anthropic. Puedes desactivar estos avisos en Ajustes › IA.',
    confirm: 'Continuar'
  }
} as const
