import { APIConnectionTimeoutError, APIError } from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { fakeClient } from './fakeClient'
import { buildReport } from './report'
import { BUDGET_USD, runSpike, SONGS, SpikeStopped, totalCost, type SpikeResult } from './spike'

const run = (options: Partial<Parameters<typeof runSpike>[0]> = {}): Promise<SpikeResult[]> =>
  runSpike({ client: fakeClient(), previous: [], save: () => {}, log: () => {}, ...options })

const failing = (error: Error) => {
  const create = vi.fn(() => Promise.reject(error))
  return { create, client: { beta: { messages: { create } } } }
}

describe('prueba de acordes (SONA-53)', () => {
  it('hace las 12 pruebas y las lee como Sona', async () => {
    const results = await run()
    expect(results).toHaveLength(12)
    expect(results.every((r) => r.status === 'ok')).toBe(true)

    const c = results.at(-1)
    expect(c?.variant).toBe('C')
    expect(c?.pages).toEqual([{ url: 'https://example.com/chords', outcome: 'url_not_allowed' }])
    // Una fuente que no salió en la búsqueda no cuenta.
    expect(c?.sources).toEqual(['https://example.com/chords'])
    expect(c?.unreadable).toEqual(['| ¿? |'])
    expect(c?.chords?.sections[2]?.key).toEqual({ tonic: 'A', mode: 'major' })
    // Da un ámbito imposible: consta que lo descarta Sona y no la IA.
    expect(c?.rangeOutcome).toBe('discardedBySona')
    // 10.000 y 1.000 tokens de Sonnet más una búsqueda.
    expect(c?.costUsd).toBeCloseTo(0.04)
  })

  it('no repite lo hecho y cuenta su gasto', async () => {
    const previous = await run()
    const { create, client } = failing(new Error('no debería llamar'))
    expect(await run({ previous, client })).toEqual(previous)
    expect(create).not.toHaveBeenCalled()
  })

  it('no llama si podría pasar del tope', async () => {
    const [first] = await run()
    if (!first) throw new Error('sin resultados')
    const previous = [{ ...first, songId: 'otra', costUsd: BUDGET_USD - 0.05 }]
    const { create, client } = failing(new Error('no debería llamar'))
    await run({ previous, client })
    expect(create).not.toHaveBeenCalled()
  })

  it('se para si la API rechaza la petición (clave, saldo)', async () => {
    const save = vi.fn()
    const { create, client } = failing(
      new APIError(401, undefined, 'clave no válida', new Headers())
    )
    await expect(run({ client, save })).rejects.toThrow(SpikeStopped)
    expect(create).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('sin respuesta, cuenta la reserva como gastada y respeta el tope', async () => {
    const { client } = failing(new APIConnectionTimeoutError())
    const results = await run({ client })
    expect(results.every((r) => r.status === 'error' && r.costUsd > 0)).toBe(true)
    expect(totalCost(results)).toBeLessThanOrEqual(BUDGET_USD)
  })

  it('el informe recoge cada canción y el motivo de que falte el ámbito', async () => {
    const report = buildReport(await run())
    for (const { title } of SONGS) expect(report).toContain(`## ${title}`)
    expect(report).toContain('la IA lo da, pero Sona lo descarta (G3 – B8)')
    expect(report).toContain('\\| G \\| D \\| Am7 \\| C \\|')
  })
})
