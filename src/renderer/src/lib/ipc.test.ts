import { describe, expect, expectTypeOf, it } from 'vitest'
import type { IpcResult } from '@shared/ipc/result'
import { err, ok } from '../test/sonaMock'
import { type IpcRequestError, isIpcRequestError, unwrap } from './ipc'

describe('unwrap', () => {
  it('devuelve el valor de un sobre correcto', () => {
    const result: IpcResult<string, 'INTERNAL'> = ok('0.1.0')
    expect(unwrap(result)).toBe('0.1.0')
    expectTypeOf(unwrap(result)).toEqualTypeOf<string>()
  })

  it('lanza IpcRequestError con el código y los details del sobre', () => {
    const result: IpcResult<number, 'CONFLICT'> = err('CONFLICT', { currentRevision: 7 })
    let caught: unknown
    try {
      unwrap(result)
    } catch (error) {
      caught = error
    }
    expect(isIpcRequestError(caught)).toBe(true)
    const error = caught as IpcRequestError<'CONFLICT'>
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('IpcRequestError')
    expect(error.code).toBe('CONFLICT')
    expect(error.details).toEqual({ currentRevision: 7 })
    expect(error.error).toEqual(result.ok ? undefined : result.error)
    expect(error.message).toBe('mock')
  })

  it('isIpcRequestError rechaza otros errores', () => {
    expect(isIpcRequestError(new Error('x'))).toBe(false)
    expect(isIpcRequestError({ code: 'INTERNAL' })).toBe(false)
  })
})
