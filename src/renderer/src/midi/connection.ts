import { MidiUnsupportedError, requestMidiInputAccess, type MidiInputAccess } from './access'

/** Entrada MIDI conectada, con lo que necesita la interfaz. */
export interface MidiInputInfo {
  readonly id: string
  readonly name: string
}

/** Último cambio de conexión, para anunciarlo (WCAG 4.1.3). */
export interface MidiConnectionChange {
  readonly kind: 'connected' | 'disconnected'
  readonly name: string
}

/**
 * Estado de la conexión del piano:
 * - `pending`: aún no ha respondido el navegador.
 * - `unsupported`: el entorno no ofrece Web MIDI.
 * - `denied`: se ha denegado el permiso de MIDI.
 * - `error`: cualquier otro fallo (p. ej. un acceso con SysEx, ADR 0010).
 * - `ready`: hay acceso; `inputs` son las entradas conectadas ahora mismo
 *   (puede estar vacía) y `lastChange`, el último cambio tras el arranque.
 */
export type MidiConnectionState =
  | { readonly status: 'pending' | 'unsupported' | 'denied' | 'error' }
  | {
      readonly status: 'ready'
      readonly inputs: readonly MidiInputInfo[]
      readonly lastChange: MidiConnectionChange | null
    }

/** Almacén externo para `useSyncExternalStore` (funciones sin `this`). */
export interface MidiConnectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => MidiConnectionState
  /** Se da de baja de los avisos del navegador (tests y cierre). */
  readonly dispose: () => void
}

const PENDING: MidiConnectionState = { status: 'pending' }

function connectedInputs(access: MidiInputAccess): MidiInputInfo[] {
  return [...access.inputs.values()]
    .filter((input) => input.state === 'connected')
    .map((input) => ({ id: input.id, name: input.name?.trim() || input.id }))
}

function sameInputs(a: readonly MidiInputInfo[], b: readonly MidiInputInfo[]): boolean {
  return (
    a.length === b.length &&
    a.every((input, i) => input.id === b[i]?.id && input.name === b[i]?.name)
  )
}

/** Qué ha cambiado en la entrada principal (la primera conectada). */
function describeChange(
  before: readonly MidiInputInfo[],
  after: readonly MidiInputInfo[]
): MidiConnectionChange | null {
  const previous = before[0]
  const current = after[0]
  if (current && current.id !== previous?.id) return { kind: 'connected', name: current.name }
  if (!current && previous) return { kind: 'disconnected', name: previous.name }
  return null
}

function failureStatus(error: unknown): 'unsupported' | 'denied' | 'error' {
  if (error instanceof MidiUnsupportedError) return 'unsupported'
  // Chromium rechaza con NotAllowedError (o SecurityError) si se deniega el permiso.
  if (error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)) {
    return 'denied'
  }
  return 'error'
}

/**
 * Estado de la conexión del piano MIDI para la barra lateral y Ajustes
 * (SONA-23, CA3). Pide el acceso con `requestMidiInputAccess` (el único punto
 * de acceso a Web MIDI, ADR 0010 D7) la primera vez que alguien se suscribe, y
 * se mantiene al día con `onInputStateChange`.
 *
 * No es un *store* de Zustand: Zustand aún no está instalado. Cuando llegue,
 * este estado puede pasar a él sin cambiar a quien usa `useMidiConnection`.
 */
export function createMidiConnectionStore(
  request: () => Promise<MidiInputAccess> = requestMidiInputAccess
): MidiConnectionStore {
  let state: MidiConnectionState = PENDING
  let started = false
  let disposed = false
  let unsubscribeAccess: (() => void) | null = null
  const listeners = new Set<() => void>()

  function setState(next: MidiConnectionState): void {
    if (next === state) return
    state = next
    for (const listener of listeners) listener()
  }

  function refresh(access: MidiInputAccess): void {
    const inputs = connectedInputs(access)
    if (state.status === 'ready') {
      if (sameInputs(state.inputs, inputs)) return
      setState({ status: 'ready', inputs, lastChange: describeChange(state.inputs, inputs) })
    } else {
      // Estado inicial: no es un cambio, no se anuncia.
      setState({ status: 'ready', inputs, lastChange: null })
    }
  }

  function start(): void {
    started = true
    request().then(
      (access) => {
        if (disposed) return
        refresh(access)
        unsubscribeAccess = access.onInputStateChange(() => refresh(access))
      },
      (error: unknown) => {
        if (disposed) return
        const status = failureStatus(error)
        if (status === 'error') console.error('[midi] no se ha podido acceder a Web MIDI', error)
        setState({ status })
      }
    )
  }

  return {
    subscribe: (listener) => {
      listeners.add(listener)
      if (!started) start()
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => state,
    dispose: () => {
      disposed = true
      unsubscribeAccess?.()
      unsubscribeAccess = null
      listeners.clear()
    }
  }
}
