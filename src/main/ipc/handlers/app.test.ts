import { describe, expect, it } from 'vitest'
import { createAppHandlers } from './app'

describe('handlers de app', () => {
  it('app:getVersion devuelve la versión de la app', async () => {
    const handlers = createAppHandlers({ getVersion: () => '0.1.0' })
    expect(await handlers['app:getVersion']()).toBe('0.1.0')
  })
})
