/**
 * Construcción de `window.sona` (ADR 0008 D5). Función pura, sin Electron,
 * para poder testearla con un transporte falso.
 *
 * Solo importa como valor `@shared/ipc/channels` (sin zod); el resto, con
 * `import type`. El preload no valida nada: valida `main`.
 */
import type { SonaApi, Unsubscribe } from '@shared/ipc/api'
import { IPC_CHANNELS, IPC_EVENTS, eventListenerName, type ChannelMap } from '@shared/ipc/channels'

/** Lo mínimo que el preload necesita de `ipcRenderer`. */
export interface IpcTransport {
  /** Sin `input`, se llama sin argumento (no con `undefined`). Devuelve el sobre tal cual. */
  invoke(channel: string, ...args: [] | [input: unknown]): Promise<unknown>
  /** Registra un listener que recibe solo el payload y devuelve la baja. */
  on(event: string, listener: (payload: unknown) => void): Unsubscribe
}

type AnyFunction = (...args: never[]) => unknown

/** Construye la API a partir de mapas de canales y eventos cualesquiera. */
export function buildApi(
  channels: ChannelMap,
  events: ChannelMap,
  transport: IpcTransport
): Record<string, Record<string, AnyFunction>> {
  const api: Record<string, Record<string, AnyFunction>> = {}
  const domainOf = (domain: string): Record<string, AnyFunction> => (api[domain] ??= {})

  for (const [domain, actions] of Object.entries(channels)) {
    for (const [action, channel] of Object.entries(actions)) {
      domainOf(domain)[action] = (input?: unknown) =>
        input === undefined ? transport.invoke(channel) : transport.invoke(channel, input)
    }
  }

  for (const [domain, facts] of Object.entries(events)) {
    for (const [fact, event] of Object.entries(facts)) {
      domainOf(domain)[eventListenerName(fact)] = (listener: (payload: unknown) => void) => {
        if (typeof listener !== 'function') throw new TypeError(`${event}: listener no válido`)
        return transport.on(event, listener)
      }
    }
  }

  return api
}

/** `window.sona` a partir del contrato real. */
export function createSonaApi(transport: IpcTransport): SonaApi {
  return buildApi(IPC_CHANNELS, IPC_EVENTS, transport) as unknown as SonaApi
}
