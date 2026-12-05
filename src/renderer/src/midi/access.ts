/**
 * Único punto de acceso a Web MIDI del renderer (ADR 0010 D7).
 *
 * - Es el **único** fichero que puede usar `navigator.requestMIDIAccess` (lo
 *   impone ESLint). Lo llama **sin argumentos**: Sona no usa SysEx.
 * - Si el navegador devuelve un acceso con `sysexEnabled: true`, se rechaza.
 * - Solo expone las **entradas** (y `statechange` de entradas). Sona no envía
 *   nada al piano en el MVP: no se exponen las salidas.
 */

/** Acceso de solo entrada a Web MIDI. */
export interface MidiInputAccess {
  /** Entradas conectadas ahora mismo (vista viva del navegador). */
  readonly inputs: ReadonlyMap<string, MIDIInput>
  /**
   * Avisa cuando una entrada se conecta, se desconecta o cambia de estado.
   * Devuelve la función para darse de baja.
   */
  onInputStateChange(listener: (input: MIDIInput) => void): () => void
}

/** El navegador no ofrece Web MIDI. */
export class MidiUnsupportedError extends Error {
  override readonly name = 'MidiUnsupportedError'
  constructor() {
    super('Web MIDI no está disponible en este entorno')
  }
}

/** El acceso concedido tiene SysEx activado: Sona no lo acepta (ADR 0010). */
export class MidiSysexEnabledError extends Error {
  override readonly name = 'MidiSysexEnabledError'
  constructor() {
    super('El acceso MIDI tiene SysEx activado; Sona no usa SysEx (ADR 0010)')
  }
}

/** Indica si el entorno ofrece Web MIDI (sin pedir permiso). */
export function isMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator
}

function isInputPort(port: MIDIPort | null): port is MIDIInput {
  return port?.type === 'input'
}

/**
 * Pide acceso a Web MIDI **sin SysEx** y devuelve solo las entradas.
 *
 * @throws {MidiUnsupportedError} si no hay Web MIDI.
 * @throws {MidiSysexEnabledError} si el acceso concedido tiene SysEx.
 * @throws el error del navegador si se deniega el permiso.
 */
export async function requestMidiInputAccess(): Promise<MidiInputAccess> {
  if (!isMidiSupported()) throw new MidiUnsupportedError()

  // Sin argumentos a propósito: nada de `{ sysex: true }` (ADR 0010 D7).
  const access = await navigator.requestMIDIAccess()
  if (access.sysexEnabled) throw new MidiSysexEnabledError()

  return {
    get inputs() {
      return access.inputs
    },
    onInputStateChange(listener) {
      const handler = (event: MIDIConnectionEvent): void => {
        if (isInputPort(event.port)) listener(event.port)
      }
      access.addEventListener('statechange', handler)
      return () => access.removeEventListener('statechange', handler)
    }
  }
}
