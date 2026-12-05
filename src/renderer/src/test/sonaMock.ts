import { IPC_CHANNELS, IPC_EVENTS, eventListenerName, type ChannelMap } from '@shared/ipc/channels'
import type { SonaApi } from '@shared/ipc/api'
import type { IpcError, IpcErrorCode, IpcErrorDetailsMap } from '@shared/ipc/errors'

/**
 * `window.sona` simulado para los tests del renderer (ADR 0011 D3).
 *
 * Por defecto **cada método falla**: las peticiones devuelven una promesa
 * rechazada y las suscripciones a eventos lanzan. Así cada test declara lo que
 * usa. Se instala con:
 *
 * ```ts
 * vi.stubGlobal('sona', createSonaMock({ app: { getVersion: () => Promise.resolve(ok('0.1.0')) } }))
 * ```
 */

/** Sustituciones por dominio: solo los métodos que use el test. */
export type SonaMockOverrides = {
  readonly [D in keyof SonaApi]?: Partial<SonaApi[D]>
}

type AnyMethod = (...args: unknown[]) => unknown

/** Crea un `SonaApi` falso a partir de `IPC_CHANNELS` e `IPC_EVENTS`. */
export function createSonaMock(overrides: SonaMockOverrides = {}): SonaApi {
  const api: Record<string, Record<string, AnyMethod>> = {}
  const channels: ChannelMap = IPC_CHANNELS
  const events: ChannelMap = IPC_EVENTS

  for (const [domain, actions] of Object.entries(channels)) {
    const methods = (api[domain] ??= {})
    for (const [action, channel] of Object.entries(actions)) {
      methods[action] = () => Promise.reject(new Error(`sin mock para ${channel}`))
    }
  }

  for (const [domain, domainEvents] of Object.entries(events)) {
    const methods = (api[domain] ??= {})
    for (const [action, event] of Object.entries(domainEvents)) {
      methods[eventListenerName(action)] = () => {
        throw new Error(`sin mock para ${event}`)
      }
    }
  }

  for (const [domain, methods] of Object.entries(overrides) as [string, object | undefined][]) {
    const target = api[domain]
    if (!target) throw new Error(`createSonaMock: el dominio "${domain}" no existe en SonaApi`)
    for (const [name, fn] of Object.entries(methods ?? {}) as [string, AnyMethod][]) {
      if (!(name in target)) {
        throw new Error(`createSonaMock: "${domain}.${name}" no existe en SonaApi`)
      }
      target[name] = fn
    }
  }

  return api as unknown as SonaApi
}

/** Sobre correcto: `{ ok: true, value }`. */
export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value }
}

/** Argumentos de `details` según el código: obligatorios solo si el código los tiene. */
type DetailsArgs<E extends IpcErrorCode> = E extends keyof IpcErrorDetailsMap
  ? [details: IpcErrorDetailsMap[E]]
  : []

/** Sobre de error: `{ ok: false, error: { code, message, details? } }`. */
export function err<E extends IpcErrorCode>(
  code: E,
  ...[details]: DetailsArgs<E>
): { ok: false; error: IpcError<E> } {
  const error =
    details === undefined ? { code, message: 'mock' } : { code, message: 'mock', details }
  return { ok: false, error: error as IpcError<E> }
}
