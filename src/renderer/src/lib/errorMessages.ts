import type { IpcError, IpcErrorCode } from '@shared/ipc/errors'

/**
 * Textos de la interfaz para los errores IPC (ADR 0008, opción A de "Mensajes
 * de error" y D7). `main` envía solo un código; el texto lo decide el front.
 *
 * `ERROR_MESSAGES` es exhaustivo por tipo: si `back` añade un código a
 * `IPC_ERROR_CODES`, el typecheck del renderer falla hasta que se traduzca aquí.
 */

/** Acción que la interfaz puede ofrecer junto al mensaje (botón o enlace). */
export type UiErrorActionKind = 'openAnthropicConsole' | 'openSettings' | 'confirm' | 'retry'

export interface UiErrorAction {
  readonly kind: UiErrorActionKind
  /** Texto del botón o enlace. */
  readonly label: string
}

/** Mensaje listo para mostrar a la usuaria. */
export interface UiErrorMessage {
  readonly text: string
  readonly action?: UiErrorAction
}

/** Traductor de cada código: recibe el error con sus `details` tipados. */
export type ErrorMessageMap = {
  readonly [K in IpcErrorCode]: (error: IpcError<K>) => UiErrorMessage
}

/** Mensaje genérico para los errores que son bugs, no situaciones de la usuaria. */
export const GENERIC_ERROR_TEXT = 'Algo ha fallado. Vuelve a intentarlo.'

const amountFormat = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

/** `0.15` → `"0,15 USD"`. Anthropic factura en USD (ADR 0006 D3). */
function formatUsd(amount: number): string {
  return `${amountFormat.format(amount)} USD`
}

/** `12` → `"12,00 €"`. */
function formatEur(amount: number): string {
  return `${amountFormat.format(amount)} €`
}

const OPEN_SETTINGS: UiErrorAction = { kind: 'openSettings', label: 'Ir a Ajustes' }

export const ERROR_MESSAGES: ErrorMessageMap = {
  // Bugs (del renderer o de main): mensaje genérico (ADR 0008 D7).
  INVALID_INPUT: () => ({ text: GENERIC_ERROR_TEXT }),
  INTERNAL: () => ({ text: GENERIC_ERROR_TEXT }),

  // Comunes.
  NOT_FOUND: () => ({ text: 'No se ha encontrado. Puede que se haya borrado.' }),
  CONFLICT: () => ({
    text: 'Esto ha cambiado mientras lo editabas. Se recargará la última versión guardada.'
  }),
  CANCELLED: () => ({ text: 'Operación cancelada.' }),

  // IA (textos de la ADR 0006 D1).
  NO_API_KEY: () => ({
    text: 'Para usar la IA, añade tu clave de la API de Anthropic en Ajustes.',
    action: OPEN_SETTINGS
  }),
  INVALID_API_KEY: () => ({
    text: 'La clave de la API no es válida o ha caducado.',
    action: OPEN_SETTINGS
  }),
  BUDGET_EXCEEDED: ({ details }) => ({
    text: `Esta acción superaría tu límite mensual de gasto en IA (${formatEur(details.limitEur)}). La IA queda en pausa hasta el mes que viene o hasta que subas el límite.`,
    action: OPEN_SETTINGS
  }),
  CONFIRMATION_REQUIRED: ({ details }) => ({
    text: `Esta acción costará unos ${formatUsd(details.typicalUsd)} (como mucho ${formatUsd(details.worstCaseUsd)}). ¿Quieres continuar?`,
    action: { kind: 'confirm', label: 'Continuar' }
  }),
  CREDIT_EXHAUSTED: () => ({
    text: 'Tu cuenta de Anthropic se ha quedado sin saldo. Recarga créditos en la consola y vuelve a intentarlo.',
    action: { kind: 'openAnthropicConsole', label: 'Abrir consola' }
  }),
  PROVIDER_LIMIT: () => ({
    text: 'Has llegado al límite de gasto que fijaste en la consola de Anthropic.'
  })
}

/** Códigos que indican un bug: se registran en consola además de mostrar el genérico. */
const BUG_CODES: ReadonlySet<IpcErrorCode> = new Set<IpcErrorCode>(['INVALID_INPUT', 'INTERNAL'])

/**
 * Traduce un error IPC al mensaje que ve la usuaria. Nunca usa `error.message`
 * (es técnico). Para `INVALID_INPUT` e `INTERNAL` lo registra en consola.
 */
export function getErrorMessage(error: IpcError): UiErrorMessage {
  if (BUG_CODES.has(error.code)) {
    console.error(`[ipc] ${error.code}: ${error.message}`, error.details)
  }
  // TypeScript no puede relacionar la clave con el tipo del error en una unión
  // (correlated union); el mapa ya garantiza la correspondencia por código.
  const translate = ERROR_MESSAGES[error.code] as (error: IpcError) => UiErrorMessage
  return translate(error)
}
