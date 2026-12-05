/**
 * Tipos derivados del contrato IPC (ADR 0008 D2). **Solo tipos**: se puede
 * importar con `import type` desde el preload y el renderer sin arrastrar zod.
 */
import type * as z from 'zod'
import type { IpcChannel, IpcEvent } from './channels'
import type { ipcContract, ipcEvents } from './contract'
import type { IpcGenericErrorCode } from './errors'
import type { IpcResult } from './result'

type Contract = typeof ipcContract
type Events = typeof ipcEvents

/** Entrada de un canal (`void` si no recibe argumento). */
export type IpcInput<C extends IpcChannel> = z.infer<Contract[C]['input']>

/** Valor de un canal cuando todo va bien. */
export type IpcOutput<C extends IpcChannel> = z.infer<Contract[C]['output']>

/** Códigos de error que puede devolver un canal: los suyos más los genéricos. */
export type IpcChannelErrors<C extends IpcChannel> =
  Contract[C]['errors'][number] | IpcGenericErrorCode

/** Sobre que devuelve `window.sona.<dominio>.<acción>()`. */
export type IpcChannelResult<C extends IpcChannel> = IpcResult<IpcOutput<C>, IpcChannelErrors<C>>

/** Contenido de un evento. */
export type IpcEventPayload<E extends IpcEvent> = z.infer<Events[E]['payload']>

/** Función para darse de baja de un evento. */
export type Unsubscribe = () => void

// ---------------------------------------------------------------------------
// Construcción de `SonaApi` con tipos mapeados.
//
// Se escribe de forma genérica (`SonaApiShape`) sobre dos mapas sencillos
// (canal → { input, result } y evento → { payload }) para poder testear la
// forma de la API con canales y eventos de ejemplo (ver `api.test.ts`), aunque
// el contrato real aún no tenga eventos.
// ---------------------------------------------------------------------------

/** Lo que el tipo mapeado necesita saber de cada canal de petición. */
export interface RequestTypes {
  input: unknown
  result: unknown
}

/** Lo que el tipo mapeado necesita saber de cada evento. */
export interface EventTypes {
  payload: unknown
}

type DomainOf<K> = K extends `${infer D}:${string}` ? D : never
type ActionOf<K> = K extends `${string}:${infer A}` ? A : never

/**
 * Método de petición: sin parámetro si la entrada es `void`/`undefined`, con
 * parámetro opcional si admite `undefined` y con parámetro obligatorio si no.
 */
export type RequestMethod<In, Result> = [In] extends [void]
  ? () => Promise<Result>
  : undefined extends In
    ? (input?: Exclude<In, undefined>) => Promise<Result>
    : (input: In) => Promise<Result>

/** Suscripción a un evento: recibe solo el `payload` y devuelve la baja. */
export type EventSubscriber<Payload> = (listener: (payload: Payload) => void) => Unsubscribe

/** API de un dominio: `<acción>` por cada canal y `on<Hecho>` por cada evento. */
type DomainApi<
  Req extends Record<string, RequestTypes>,
  Ev extends Record<string, EventTypes>,
  D extends string
> = {
  readonly [
    K in (keyof Req | keyof Ev) & `${D}:${string}` as K extends keyof Req
      ? ActionOf<K>
      : `on${Capitalize<ActionOf<K>>}`
  ]: K extends keyof Req
    ? RequestMethod<Req[K]['input'], Req[K]['result']>
    : K extends keyof Ev
      ? EventSubscriber<Ev[K]['payload']>
      : never
}

/** `window.sona` a partir de los mapas de canales y eventos. */
export type SonaApiShape<
  Req extends Record<string, RequestTypes>,
  Ev extends Record<string, EventTypes>
> = {
  readonly [D in DomainOf<keyof Req> | DomainOf<keyof Ev>]: DomainApi<Req, Ev, D>
}

type ContractRequestTypes = {
  [C in IpcChannel]: { input: IpcInput<C>; result: IpcChannelResult<C> }
}

type ContractEventTypes = {
  [E in IpcEvent]: { payload: IpcEventPayload<E> }
}

/**
 * API que el preload expone en `window.sona` (ADR 0008 D2 y D5).
 *
 * - `window.sona.<dominio>.<acción>(input?)` → `Promise<IpcChannelResult<C>>`.
 *   No lanza por errores de la operación: devuelve el sobre `{ ok, ... }`.
 * - `window.sona.<dominio>.on<Hecho>(listener)` → función para darse de baja.
 */
export type SonaApi = SonaApiShape<ContractRequestTypes, ContractEventTypes>
