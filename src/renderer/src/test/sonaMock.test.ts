import { describe, expect, it } from 'vitest'
import { createSonaMock, err, ok } from './sonaMock'

describe('createSonaMock', () => {
  it('rechaza por defecto los métodos sin sustituir, indicando el canal', async () => {
    const sona = createSonaMock()
    await expect(sona.app.getVersion()).rejects.toThrow('sin mock para app:getVersion')
  })

  it('usa las sustituciones indicadas', async () => {
    const sona = createSonaMock({ app: { getVersion: () => Promise.resolve(ok('9.9.9')) } })
    await expect(sona.app.getVersion()).resolves.toEqual({ ok: true, value: '9.9.9' })
  })

  it('falla si se sustituye un método que no existe en SonaApi', () => {
    const overrides = { app: { getNothing: () => Promise.resolve(ok(1)) } }
    expect(() => createSonaMock(overrides as never)).toThrow('app.getNothing')
  })
})

describe('err', () => {
  it('construye un sobre de error con details solo si se pasan', () => {
    expect(err('NOT_FOUND')).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'mock' } })
    expect(err('CONFLICT', { currentRevision: 2 })).toEqual({
      ok: false,
      error: { code: 'CONFLICT', message: 'mock', details: { currentRevision: 2 } }
    })
  })
})
