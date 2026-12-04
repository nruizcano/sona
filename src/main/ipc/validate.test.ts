import { describe, expect, it } from 'vitest'
import { IpcValidationError, expectNoArgs } from './validate'

describe('expectNoArgs', () => {
  it('acepta una llamada sin argumentos', () => {
    expect(expectNoArgs('app:getVersion', [])).toEqual([])
  })

  it('rechaza argumentos inesperados sin incluirlos en el mensaje', () => {
    const call = (): unknown => expectNoArgs('app:getVersion', ['secreto'])
    expect(call).toThrow(IpcValidationError)
    expect(call).not.toThrow(/secreto/)
  })
})
