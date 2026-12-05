/**
 * Mensajes de error de la interfaz (ADR 0008 D7, ADR 0012 D12 punto 3). Una
 * clave por código de `IPC_ERROR_CODES`; `INVALID_INPUT` e `INTERNAL` usan
 * `generic` (son bugs). Los textos de la IA son los de la ADR 0006 D1.
 * Las cantidades llegan ya formateadas con `useFormatters()` (`{{limit}}` =
 * "5,00 €").
 */
export const errors = {
  generic: 'Algo ha fallado. Vuelve a intentarlo.',
  codes: {
    NOT_FOUND: 'No se ha encontrado. Puede que se haya borrado.',
    CONFLICT: 'Esto ha cambiado mientras lo editabas. Se recargará la última versión guardada.',
    CANCELLED: 'Operación cancelada.',
    NO_API_KEY: 'Para usar la IA, añade tu clave de la API de Anthropic en Ajustes.',
    INVALID_API_KEY: 'La clave de la API no es válida o ha caducado.',
    BUDGET_EXCEEDED:
      'Esta acción superaría tu límite mensual de gasto en IA ({{limit}}). La IA queda en pausa hasta el mes que viene o hasta que subas el límite.',
    CONFIRMATION_REQUIRED:
      'Esta acción costará unos {{typical}} (como mucho {{worstCase}}). ¿Quieres continuar?',
    CREDIT_EXHAUSTED:
      'Tu cuenta de Anthropic se ha quedado sin saldo. Recarga créditos en la consola y vuelve a intentarlo.',
    PROVIDER_LIMIT: 'Has llegado al límite de gasto que fijaste en la consola de Anthropic.'
  },
  actions: {
    openSettings: 'Ir a Ajustes',
    confirm: 'Continuar',
    openAnthropicConsole: 'Abrir consola'
  }
} as const
