import * as z from 'zod'
import { describe, expect, it, vi, type Mock } from 'vitest'
import { dispatch, toValidationIssues, type IpcHandlers, type IpcLogger } from './dispatch'
import { AppError } from './errors'
import { failingHandlers } from './testHandlers'

type LogFn = IpcLogger['warn']

function fakeLogger(): { warn: Mock<LogFn>; error: Mock<LogFn> } {
  return { warn: vi.fn<LogFn>(), error: vi.fn<LogFn>() }
}

function handlersWith(getVersion: IpcHandlers['app:getVersion']): IpcHandlers {
  return failingHandlers({ 'app:getVersion': getVersion })
}

const okHandlers = handlersWith(() => '1.2.3')

describe('dispatch', () => {
  it('entrada válida → { ok: true, value }', async () => {
    const result = await dispatch('app:getVersion', [], okHandlers, { validateOutput: true })
    expect(result).toEqual({ ok: true, value: '1.2.3' })
  })

  it('admite handlers asíncronos', async () => {
    const handlers = handlersWith(() => Promise.resolve('2.0.0'))
    const result = await dispatch('app:getVersion', [], handlers, { validateOutput: true })
    expect(result).toEqual({ ok: true, value: '2.0.0' })
  })

  it('entrada inválida → INVALID_INPUT sin los valores recibidos y sin llamar al handler', async () => {
    const handler = vi.fn(() => '1.2.3')
    const result = await dispatch('app:getVersion', ['secreto'], handlersWith(handler), {
      validateOutput: true
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INVALID_INPUT')
    if (result.error.code !== 'INVALID_INPUT') return
    expect(result.error.details.issues).toEqual([{ path: '', code: 'invalid_type' }])
    expect(JSON.stringify(result)).not.toContain('secreto')
    expect(handler).not.toHaveBeenCalled()
  })

  it('más de un argumento → INVALID_INPUT', async () => {
    const handler = vi.fn(() => '1.2.3')
    const result = await dispatch('app:getVersion', [undefined, 'secreto'], handlersWith(handler), {
      validateOutput: true
    })
    expect(result).toEqual({
      ok: false,
      error: {
        code: 'INVALID_INPUT',
        message: 'IPC app:getVersion: entrada no válida',
        details: { issues: [{ path: '', code: 'too_many_arguments' }] }
      }
    })
    expect(handler).not.toHaveBeenCalled()
  })

  it('AppError → su código, mensaje y details', async () => {
    const logger = fakeLogger()
    const handlers = handlersWith(() => {
      throw new AppError('CONFLICT', 'revisión desactualizada', { currentRevision: 7 })
    })
    const result = await dispatch('app:getVersion', [], handlers, { validateOutput: false, logger })
    expect(result).toEqual({
      ok: false,
      error: {
        code: 'CONFLICT',
        message: 'revisión desactualizada',
        details: { currentRevision: 7 }
      }
    })
    // El resultado es un objeto plano: sobrevive al structured clone del IPC.
    expect(structuredClone(result)).toEqual(result)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('AppError sin details no añade la propiedad', async () => {
    const handlers = handlersWith(() => {
      throw new AppError('NOT_FOUND', 'no existe')
    })
    const result = await dispatch('app:getVersion', [], handlers, {
      validateOutput: false,
      logger: fakeLogger()
    })
    expect(result).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'no existe' } })
    if (!result.ok) expect('details' in result.error).toBe(false)
  })

  it('en modo estricto avisa si el código de AppError no está declarado en el canal', async () => {
    const logger = fakeLogger()
    const handlers = handlersWith(() => {
      throw new AppError('NOT_FOUND', 'no existe')
    })
    await dispatch('app:getVersion', [], handlers, { validateOutput: true, logger })
    expect(logger.warn).toHaveBeenCalledOnce()
  })

  it('excepción cualquiera → INTERNAL sin pila ni mensaje original, y se registra', async () => {
    const logger = fakeLogger()
    const boom = new Error('C:\\Users\\alguien\\secreto.db: fallo')
    const handlers = handlersWith(() => {
      throw boom
    })
    const result = await dispatch('app:getVersion', [], handlers, { validateOutput: true, logger })
    expect(result).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Error interno' } })
    expect(JSON.stringify(result)).not.toContain('secreto')
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('app:getVersion'), boom)
  })

  it('salida incorrecta con validateOutput → INTERNAL y se registra', async () => {
    const logger = fakeLogger()
    const handlers = handlersWith(() => 42 as unknown as string)
    const result = await dispatch('app:getVersion', [], handlers, { validateOutput: true, logger })
    expect(result).toEqual({ ok: false, error: { code: 'INTERNAL', message: 'Error interno' } })
    expect(logger.error).toHaveBeenCalledOnce()
  })

  it('sin validateOutput no se valida la salida (app empaquetada)', async () => {
    const handlers = handlersWith(() => 42 as unknown as string)
    const result = await dispatch('app:getVersion', [], handlers, { validateOutput: false })
    expect(result).toEqual({ ok: true, value: 42 })
  })
})

describe('toValidationIssues', () => {
  it('conserva solo la ruta y el código, nunca los valores', () => {
    const schema = z.strictObject({
      id: z.uuid(),
      items: z.array(z.strictObject({ n: z.int() }))
    })
    const parsed = schema.safeParse({
      id: 'secreto',
      items: [{ n: 1 }, { n: 'secreto' }],
      extra: 'secreto'
    })
    expect(parsed.success).toBe(false)
    if (parsed.success) return
    const issues = toValidationIssues(parsed.error.issues)
    expect(issues).toEqual(
      expect.arrayContaining([
        { path: 'id', code: 'invalid_format' },
        { path: 'items.1.n', code: 'invalid_type' },
        { path: '', code: 'unrecognized_keys' }
      ])
    )
    expect(JSON.stringify(issues)).not.toContain('secreto')
  })
})
