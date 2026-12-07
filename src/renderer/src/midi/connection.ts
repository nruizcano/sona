import { MidiUnsupportedError, requestMidiInputAccess, type MidiInputAccess } from './access'
import type { MidiInputSource, MidiMessage } from './messages'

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
 *   (puede estar vacía); `selectedId`, la entrada que usa Sona (la elegida si
 *   sigue conectada; si no, la primera; `null` si no hay ninguna), y
 *   `lastChange`, el último cambio de conexión tras el arranque.
 */
export type MidiConnectionState =
  | { readonly status: 'pending' | 'unsupported' | 'denied' | 'error' }
  | {
      readonly status: 'ready'
      readonly inputs: readonly MidiInputInfo[]
      readonly selectedId: string | null
      readonly lastChange: MidiConnectionChange | null
    }

/** Almacén externo para `useSyncExternalStore` (funciones sin `this`). */
export interface MidiConnectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => MidiConnectionState
  /**
   * Elige la entrada que usa Sona (SONA-32, CA1). Se recuerda durante la
   * sesión: si se desconecta, se usa otra y, al volver, se recupera.
   */
  readonly select: (id: string) => void
  /** Mensajes de la entrada que usa Sona; sigue a la selección y a los cambios de conexión. */
  readonly messages: MidiInputSource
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

/** La entrada que usa Sona: la preferida si está conectada; si no, la primera. */
function effectiveSelection(
  inputs: readonly MidiInputInfo[],
  preferredId: string | null
): string | null {
  if (preferredId !== null && inputs.some((input) => input.id === preferredId)) return preferredId
  return inputs[0]?.id ?? null
}

/**
 * Qué cambio anunciar: primero, la desconexión de la entrada en uso; después,
 * una entrada nueva; por último, la desconexión de otra entrada.
 */
function describeChange(
  before: readonly MidiInputInfo[],
  after: readonly MidiInputInfo[],
  selectedBefore: string | null
): MidiConnectionChange | null {
  const afterIds = new Set(after.map((input) => input.id))
  const beforeIds = new Set(before.map((input) => input.id))
  const removed = before.filter((input) => !afterIds.has(input.id))
  const added = after.filter((input) => !beforeIds.has(input.id))
  const removedSelected = removed.find((input) => input.id === selectedBefore)
  if (removedSelected) return { kind: 'disconnected', name: removedSelected.name }
  if (added[0]) return { kind: 'connected', name: added[0].name }
  if (removed[0]) return { kind: 'disconnected', name: removed[0].name }
  return null
}

function closePort(input: MIDIInput): void {
  // `close` devuelve una promesa; un fallo al cerrar no afecta a la interfaz.
  input.close().catch(() => {})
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
  let access: MidiInputAccess | null = null
  /** Entrada elegida por la usuaria (solo en memoria, durante la sesión). */
  let preferredId: string | null = null
  const listeners = new Set<() => void>()
  const messageListeners = new Set<(message: MidiMessage) => void>()
  /** Entrada a la que se está escuchando (solo si alguien quiere mensajes). */
  let attached: MIDIInput | null = null

  function onMidiMessage(event: Event): void {
    const { data, timeStamp } = event as MIDIMessageEvent
    if (!data) return
    const message: MidiMessage = { data, timeStamp }
    for (const listener of messageListeners) listener(message)
  }

  /**
   * Escucha la entrada en uso mientras haya quien quiera sus mensajes. Añadir
   * el oyente de `midimessage` abre el puerto (Web MIDI lo abre implícitamente);
   * al dejar de escuchar se cierra, para no tener el piano ocupado sin motivo.
   */
  function syncAttachment(): void {
    const selectedId = state.status === 'ready' ? state.selectedId : null
    const target =
      messageListeners.size > 0 && access && selectedId !== null
        ? (access.inputs.get(selectedId) ?? null)
        : null
    if (target === attached) return
    if (attached) {
      attached.removeEventListener('midimessage', onMidiMessage)
      closePort(attached)
    }
    attached = target
    attached?.addEventListener('midimessage', onMidiMessage)
  }

  function setState(next: MidiConnectionState): void {
    if (next === state) return
    state = next
    syncAttachment()
    for (const listener of listeners) listener()
  }

  function refresh(current: MidiInputAccess): void {
    const inputs = connectedInputs(current)
    const selectedId = effectiveSelection(inputs, preferredId)
    if (state.status === 'ready') {
      if (sameInputs(state.inputs, inputs)) return
      setState({
        status: 'ready',
        inputs,
        selectedId,
        lastChange: describeChange(state.inputs, inputs, state.selectedId) ?? state.lastChange
      })
    } else {
      // Estado inicial: no es un cambio, no se anuncia.
      setState({ status: 'ready', inputs, selectedId, lastChange: null })
    }
  }

  function start(): void {
    started = true
    request().then(
      (granted) => {
        if (disposed) return
        access = granted
        refresh(granted)
        unsubscribeAccess = granted.onInputStateChange(() => refresh(granted))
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
    select: (id) => {
      preferredId = id
      if (state.status !== 'ready') return
      const selectedId = effectiveSelection(state.inputs, preferredId)
      if (selectedId !== state.selectedId) setState({ ...state, selectedId })
    },
    messages: {
      subscribe: (listener) => {
        messageListeners.add(listener)
        syncAttachment()
        return () => {
          messageListeners.delete(listener)
          syncAttachment()
        }
      }
    },
    dispose: () => {
      disposed = true
      unsubscribeAccess?.()
      unsubscribeAccess = null
      messageListeners.clear()
      syncAttachment()
      listeners.clear()
    }
  }
}
