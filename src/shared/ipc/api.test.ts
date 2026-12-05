import { describe, expectTypeOf, it } from 'vitest'
import type { IpcChannelResult, SonaApi, SonaApiShape, Unsubscribe } from './api'
import type { IpcError } from './errors'
import type { IpcResult } from './result'

// Tests de tipos (ADR 0008 D2): fijan la forma de `window.sona`. Fallan en el
// typecheck (`npm run typecheck:node`), no al ejecutar Vitest.

describe('SonaApi', () => {
  it('app.getVersion() no recibe argumentos y devuelve el sobre', () => {
    expectTypeOf<SonaApi['app']['getVersion']>().parameters.toEqualTypeOf<[]>()
    expectTypeOf<SonaApi['app']['getVersion']>().returns.toEqualTypeOf<
      Promise<IpcResult<string, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    expectTypeOf<IpcChannelResult<'app:getVersion'>>().toEqualTypeOf<
      IpcResult<string, 'INVALID_INPUT' | 'INTERNAL'>
    >()
  })

  it('solo tiene los dominios del contrato', () => {
    expectTypeOf<keyof SonaApi>().toEqualTypeOf<'app'>()
    expectTypeOf<keyof SonaApi['app']>().toEqualTypeOf<'getVersion'>()
  })
})

describe('SonaApiShape (canales y eventos de ejemplo)', () => {
  type SpendResult = IpcResult<{ usd: number }, 'INTERNAL'>
  type Api = SonaApiShape<
    {
      'ai:getSpend': { input: void; result: SpendResult }
      'songs:get': { input: { id: string }; result: IpcResult<string> }
      'songs:list': { input: { query: string } | undefined; result: IpcResult<string[]> }
    },
    {
      'ai:spendChanged': { payload: { usd: number } }
      'songs:fillProgress': { payload: { completed: number; total: number } }
    }
  >

  it('agrupa por dominio y convierte los eventos en on<Hecho>', () => {
    expectTypeOf<keyof Api>().toEqualTypeOf<'ai' | 'songs'>()
    expectTypeOf<keyof Api['ai']>().toEqualTypeOf<'getSpend' | 'onSpendChanged'>()
    expectTypeOf<keyof Api['songs']>().toEqualTypeOf<'get' | 'list' | 'onFillProgress'>()
  })

  it('tipa la entrada de cada método', () => {
    expectTypeOf<Api['ai']['getSpend']>().toEqualTypeOf<() => Promise<SpendResult>>()
    expectTypeOf<Api['songs']['get']>().parameters.toEqualTypeOf<[input: { id: string }]>()
    expectTypeOf<Api['songs']['list']>().parameters.toEqualTypeOf<[input?: { query: string }]>()
  })

  it('un evento entrega solo el payload y devuelve la baja', () => {
    expectTypeOf<Api['ai']['onSpendChanged']>().toEqualTypeOf<
      (listener: (payload: { usd: number }) => void) => Unsubscribe
    >()
  })
})

describe('IpcError', () => {
  it('exige details en los códigos que los tienen y los prohíbe en el resto', () => {
    expectTypeOf<IpcError<'CONFLICT'>>().toEqualTypeOf<
      { code: 'CONFLICT'; message: string } & { details: { currentRevision: number } }
    >()
    expectTypeOf<IpcError<'NOT_FOUND'>['details']>().toEqualTypeOf<undefined>()
  })
})
