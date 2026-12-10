/** Textos de los componentes base de `src/renderer/src/ui/` (ADR 0014 D2). */
export const ui = {
  loading: 'Cargando…',
  close: 'Cerrar',
  cancel: 'Cancelar',
  // Prefijo solo para lectores de pantalla: el aviso no depende del color ni del icono.
  alertPrefix: {
    danger: 'Error:',
    warning: 'Aviso:',
    success: 'Hecho:',
    info: 'Información:'
  },
  provenance: {
    ai: 'IA, por verificar',
    // Valor de la IA que la autora ha marcado como verificado (SONA-36).
    aiVerified: 'IA, verificado',
    user: 'Editado por mí',
    // Prefijo para lectores de pantalla delante del nombre de la fuente.
    source: 'Fuente:'
  },
  stage: {
    legend: 'Leyenda de las manos'
  },
  externalLink: {
    // Solo para lectores de pantalla, detrás del texto del enlace (el icono lo dice a la vista).
    opensInBrowser: '(se abre en el navegador)'
  }
} as const
