import type { SonaApi } from '@shared/ipc/api'
import type { PreferredMidiInput } from '@shared/midi/preferredInput'
import { MidiUnsupportedError, requestMidiInputAccess, type MidiInputAccess } from './access'
import type { MidiInputSource, MidiMessage } from './messages'

/**
 * Dónde se guarda el piano preferido entre sesiones (SONA-48): en la app,
 * `window.sona.midi`; en los tests, un falso. Sin él, la elección solo dura la
 * sesión.
 */
export type MidiPreferenceStorage = Pick<SonaApi['midi'], 'getPreferredInput' | 'setPreferredInput'>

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
 *   (puede estar vacía); `selectedId`, la entrada que usa Sona (la preferida
 *   si está conectada, por `id` o por nombre; si no, la primera; `null` si no
 *   hay ninguna), y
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
   * Elige la entrada que usa Sona (SONA-32, CA1) y la guarda para las próximas
   * sesiones (SONA-48). Si se desconecta, se usa otra y, al volver, se
   * recupera. La elección se aplica en el acto, se guarde o no: la promesa
   * dice si se ha guardado (`false` si ha fallado; nunca rechaza).
   */
  readonly select: (id: string) => Promise<boolean>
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

/** Nombre de un puerto tal como se guarda: sin espacios sobrantes; `''` si no tiene. */
function portName(access: MidiInputAccess | null, id: string): string {
  return access?.inputs.get(id)?.name?.trim() ?? ''
}

/**
 * La entrada que usa Sona (SONA-48):
 * 1. la preferida, si está conectada con el mismo `id`;
 * 2. si no, una conectada con el mismo nombre (Chromium puede cambiar el `id`
 *    de un mismo piano), salvo que el nombre esté vacío;
 * 3. si no, la primera conectada (sin olvidar la preferida, que se recupera
 *    cuando vuelva).
 */
function effectiveSelection(
  inputs: readonly MidiInputInfo[],
  preferred: PreferredMidiInput | null,
  access: MidiInputAccess | null
): string | null {
  if (preferred !== null) {
    if (inputs.some((input) => input.id === preferred.id)) return preferred.id
    if (preferred.name !== '') {
      const sameName = inputs.find((input) => portName(access, input.id) === preferred.name)
      if (sameName) return sameName.id
    }
  }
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
 * No es un *store* de Zustand (no se migró en SONA-49). Puede pasar a uno sin
 * cambiar a quien usa `useMidiConnection`.
 */
export function createMidiConnectionStore(
  request: () => Promise<MidiInputAccess> = requestMidiInputAccess,
  storage: MidiPreferenceStorage | null = null
): MidiConnectionStore {
  let state: MidiConnectionState = PENDING
  let started = false
  let disposed = false
  let unsubscribeAccess: (() => void) | null = null
  let access: MidiInputAccess | null = null
  /**
   * Piano preferido: el guardado (llega de `storage` al arrancar) o el elegido
   * en esta sesión. No se borra aunque no esté conectado.
   */
  let preferred: PreferredMidiInput | null = null
  /**
   * La usuaria ya ha elegido en esta sesión: su elección gana a la guardada,
   * aunque esta llegue después (carrera al arrancar).
   */
  let chosenThisSession = false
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
   * Cierra una entrada que ya no se escucha. Cerrar tarda: si entretanto se ha
   * vuelto a escuchar (al cambiar de pantalla), Chromium la da por abierta y la
   * deja cerrada al terminar, así que se abre otra vez.
   */
  function closePort(input: MIDIInput): void {
    input
      .close()
      .then(() => (attached === input ? input.open() : undefined))
      // Un fallo al cerrar o abrir no afecta a la interfaz.
      .catch(() => {})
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

  /** Guarda el preferido; `false` si falla (nunca rechaza). */
  async function save(input: PreferredMidiInput): Promise<boolean> {
    if (!storage) return true
    try {
      const result = await storage.setPreferredInput({ input })
      if (result.ok) return true
      console.error('[midi] no se ha podido guardar el piano preferido', result.error)
    } catch (error) {
      console.error('[midi] no se ha podido guardar el piano preferido', error)
    }
    return false
  }

  /**
   * Si la entrada en uso es la preferida reconocida por el nombre (con otro
   * `id`), guarda el `id` nuevo. Un fallo solo se registra: la usuaria no ha
   * hecho nada y la próxima vez se volverá a reconocer por el nombre.
   */
  function adoptRenamedPreferred(selectedId: string | null): void {
    if (preferred === null || selectedId === null || selectedId === preferred.id) return
    if (preferred.name === '' || portName(access, selectedId) !== preferred.name) return
    preferred = { id: selectedId, name: preferred.name }
    void save(preferred)
  }

  /** Vuelve a calcular la entrada en uso (p. ej. al llegar el preferido guardado). */
  function reselect(): void {
    if (state.status !== 'ready') return
    const selectedId = effectiveSelection(state.inputs, preferred, access)
    adoptRenamedPreferred(selectedId)
    if (selectedId !== state.selectedId) setState({ ...state, selectedId })
  }

  function refresh(current: MidiInputAccess): void {
    const inputs = connectedInputs(current)
    const selectedId = effectiveSelection(inputs, preferred, current)
    adoptRenamedPreferred(selectedId)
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

  /** Lee el piano guardado. Si falla, se sigue sin él (la primera entrada). */
  function loadPreferred(): void {
    if (!storage) return
    storage.getPreferredInput().then(
      (result) => {
        if (disposed || chosenThisSession) return
        if (!result.ok) {
          console.error('[midi] no se ha podido leer el piano preferido', result.error)
          return
        }
        preferred = result.value
        reselect()
      },
      (error: unknown) => {
        if (!disposed) console.error('[midi] no se ha podido leer el piano preferido', error)
      }
    )
  }

  function start(): void {
    started = true
    // En paralelo con el permiso: si el guardado llega después, se cambia a él.
    loadPreferred()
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
      chosenThisSession = true
      preferred = { id, name: portName(access, id) }
      reselect()
      return save(preferred)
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
