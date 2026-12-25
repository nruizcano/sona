import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { AiResponseFailureReason, IpcError, IpcErrorCode } from '@shared/ipc/errors'
import { useFormatters, type Formatters } from '../i18n/format'

/**
 * Textos de la interfaz para los errores IPC (ADR 0008 D7 y ADR 0012 D12
 * punto 3). `main` envía solo un código; el texto sale del *namespace*
 * `errors` del catálogo del idioma efectivo, y las cantidades se formatean con
 * `useFormatters()`.
 *
 * `ERROR_MESSAGES` es exhaustivo por tipo: si `back` añade un código a
 * `IPC_ERROR_CODES`, el typecheck del renderer falla hasta que se traduzca aquí
 * (y en los catálogos).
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

/** Lo que necesita cada traductor: textos y formatos del idioma efectivo. */
export interface ErrorMessageContext {
  readonly t: TFunction<'errors'>
  readonly fmt: Formatters
}

/** Traductor de cada código: recibe el error con sus `details` tipados. */
export type ErrorMessageMap = {
  readonly [K in IpcErrorCode]: (error: IpcError<K>, context: ErrorMessageContext) => UiErrorMessage
}

const generic = (_error: IpcError, { t }: ErrorMessageContext): UiErrorMessage => ({
  text: t('generic')
})

const retry = (t: TFunction<'errors'>): UiErrorAction => ({
  kind: 'retry',
  label: t('actions.retry')
})

const openSettings = (t: TFunction<'errors'>): UiErrorAction => ({
  kind: 'openSettings',
  label: t('actions.openSettings')
})

/** Los motivos técnicos de una respuesta que no sirve, agrupados por lo que puede hacer la usuaria. */
const AI_RESPONSE_TEXT = {
  refusal: 'refused',
  max_tokens: 'cut',
  context_window_exceeded: 'cut',
  incomplete: 'unfinished',
  unexpected_stop: 'unreadable',
  invalid_output: 'unreadable'
} as const satisfies Record<AiResponseFailureReason, string>

export const ERROR_MESSAGES: ErrorMessageMap = {
  // Bugs (del renderer o de main): mensaje genérico (ADR 0008 D7).
  INVALID_INPUT: generic,
  INTERNAL: generic,

  // Comunes.
  NOT_FOUND: (_error, { t }) => ({ text: t('codes.NOT_FOUND') }),
  CONFLICT: (_error, { t }) => ({ text: t('codes.CONFLICT') }),
  CANCELLED: (_error, { t }) => ({ text: t('codes.CANCELLED') }),

  // IA (textos de la ADR 0006 D1).
  NO_API_KEY: (_error, { t }) => ({ text: t('codes.NO_API_KEY'), action: openSettings(t) }),
  INVALID_API_KEY: (_error, { t }) => ({
    text: t('codes.INVALID_API_KEY'),
    action: openSettings(t)
  }),
  // Importes en euros (decisión de la autora, ADR 0006 D2 y D8): `main` envía
  // el equivalente en EUR con el tipo vigente, así que aquí no se convierte.
  BUDGET_EXCEEDED: ({ details }, { t, fmt }) => ({
    text: t('codes.BUDGET_EXCEEDED', {
      estimate: fmt.eur(details.estimateEur),
      limit: fmt.eur(details.limitEur),
      month: fmt.eur(details.monthEur)
    }),
    action: openSettings(t)
  }),
  CONFIRMATION_REQUIRED: ({ details }, { t, fmt }) => ({
    text: t('codes.CONFIRMATION_REQUIRED', {
      typical: fmt.eur(details.typicalEur),
      worstCase: fmt.eur(details.worstCaseEur)
    }),
    action: { kind: 'confirm', label: t('actions.confirm') }
  }),
  // Saldo agotado (ADR 0006 D1): es esperable (recarga manual). La IA queda en
  // pausa hasta recargar en la consola; el resto de la app sigue.
  CREDIT_EXHAUSTED: (_error, { t }) => ({
    text: t('codes.CREDIT_EXHAUSTED'),
    action: { kind: 'openAnthropicConsole', label: t('actions.openAnthropicConsole') }
  }),
  PROVIDER_LIMIT: (_error, { t }) => ({ text: t('codes.PROVIDER_LIMIT') }),

  // IA en la ficha (SONA-38). Las tres primeras se han cobrado: el texto lo dice.
  // Sin acción: quien los muestra ya tiene el botón para volver a pedirlo.
  AI_SONG_UNKNOWN: (_error, { t }) => ({ text: t('codes.AI_SONG_UNKNOWN') }),
  AI_NO_SOURCES: (_error, { t }) => ({ text: t('codes.AI_NO_SOURCES') }),
  AI_RESPONSE_UNUSABLE: ({ details }, { t }) => ({
    text: t(`codes.AI_RESPONSE_UNUSABLE.${AI_RESPONSE_TEXT[details.reason]}`)
  }),
  AI_NOT_APPLICABLE: (_error, { t }) => ({ text: t('codes.AI_NOT_APPLICABLE') }),

  // Secretos: safeStorage no puede cifrar ni descifrar (reintentar no lo arregla).
  ENCRYPTION_UNAVAILABLE: (_error, { t }) => ({ text: t('codes.ENCRYPTION_UNAVAILABLE') }),

  // Servicios externos: fallos pasajeros, se ofrece reintentar.
  NETWORK_ERROR: (_error, { t }) => ({ text: t('codes.NETWORK_ERROR'), action: retry(t) }),
  SERVICE_UNAVAILABLE: (_error, { t }) => ({
    text: t('codes.SERVICE_UNAVAILABLE'),
    action: retry(t)
  }),
  RATE_LIMITED: (_error, { t }) => ({ text: t('codes.RATE_LIMITED'), action: retry(t) }),

  // Canciones (SONA-28, H-020 CA3). Sin acción: quien lo muestra (P2) ofrece
  // "Abrir su ficha" con el `songId` de los details.
  SONG_ALREADY_EXISTS: (_error, { t }) => ({ text: t('codes.SONG_ALREADY_EXISTS') }),

  // Partitura que esta versión no puede abrir (SONA-60).
  SCORE_NEWER_VERSION: (_error, { t }) => ({ text: t('codes.SCORE_NEWER_VERSION') }),
  SCORE_UNREADABLE: (_error, { t }) => ({ text: t('codes.SCORE_UNREADABLE') }),

  // Ficheros y copias de seguridad (SONA-41, ADR 0017 D3 y D5). Sin acción:
  // quien los muestra (Ajustes › Copias de seguridad) ya tiene sus botones.
  BACKUP_INVALID: (_error, { t }) => ({ text: t('codes.BACKUP_INVALID') }),
  BACKUP_NEWER_VERSION: (_error, { t }) => ({ text: t('codes.BACKUP_NEWER_VERSION') }),
  DISK_FULL: ({ details }, { t, fmt }) => ({
    text: t('codes.DISK_FULL', {
      required: fmt.number(Math.ceil(details.requiredMb), {
        style: 'unit',
        unit: 'megabyte',
        maximumFractionDigits: 0
      })
    })
  }),
  FILE_ACCESS_DENIED: (_error, { t }) => ({ text: t('codes.FILE_ACCESS_DENIED') }),
  OPEN_FOLDER_FAILED: (_error, { t }) => ({ text: t('codes.OPEN_FOLDER_FAILED') }),
  RESTORE_ALREADY_PENDING: (_error, { t }) => ({ text: t('codes.RESTORE_ALREADY_PENDING') })
}

/** Códigos que indican un bug: se registran en consola además de mostrar el genérico. */
const BUG_CODES: ReadonlySet<IpcErrorCode> = new Set<IpcErrorCode>(['INVALID_INPUT', 'INTERNAL'])

/**
 * Traduce un error IPC al mensaje que ve la usuaria. Nunca usa `error.message`
 * (es técnico). Para `INVALID_INPUT` e `INTERNAL` lo registra en consola.
 */
export function getErrorMessage(error: IpcError, context: ErrorMessageContext): UiErrorMessage {
  if (BUG_CODES.has(error.code)) {
    console.error(`[ipc] ${error.code}: ${error.message}`, error.details)
  }
  // TypeScript no puede relacionar la clave con el tipo del error en una unión
  // (correlated union); el mapa ya garantiza la correspondencia por código.
  const translate = ERROR_MESSAGES[error.code] as (
    error: IpcError,
    context: ErrorMessageContext
  ) => UiErrorMessage
  return translate(error, context)
}

/**
 * `getErrorMessage` con los textos y formatos del idioma efectivo. La función
 * devuelta cambia al cambiar de idioma. Sin error (el puente rechazó la
 * promesa), devuelve el mensaje genérico.
 */
export function useErrorMessage(): (error: IpcError | null) => UiErrorMessage {
  const { t } = useTranslation('errors')
  const fmt = useFormatters()
  return useCallback(
    (error) => (error ? getErrorMessage(error, { t, fmt }) : { text: t('generic') }),
    [t, fmt]
  )
}
