import { describe, expect, it } from 'vitest'
import { createRateLimiter } from './rateLimiter'
import { createVirtualClock } from './testing'

function setup(minIntervalMs = 1000) {
  const clock = createVirtualClock(0)
  const limiter = createRateLimiter({ minIntervalMs, now: clock.now, sleep: clock.sleep })
  const starts: number[] = []
  const task =
    <T>(value: T, durationMs = 0) =>
    async (): Promise<T> => {
      starts.push(clock.now())
      if (durationMs > 0) await clock.sleep(durationMs)
      return value
    }
  return { clock, limiter, starts, task }
}

describe('createRateLimiter', () => {
  it('separa las peticiones simultáneas al menos 1 s (1 petición/s)', async () => {
    const { limiter, starts, task } = setup()
    const results = await Promise.all([
      limiter.schedule(task('a')),
      limiter.schedule(task('b')),
      limiter.schedule(task('c'))
    ])
    expect(results).toEqual(['a', 'b', 'c'])
    expect(starts).toEqual([0, 1000, 2000])
  })

  it('no ejecuta dos tareas a la vez: espera a que termine la anterior', async () => {
    const { limiter, starts, task } = setup()
    await Promise.all([limiter.schedule(task('lenta', 2500)), limiter.schedule(task('b'))])
    expect(starts).toEqual([0, 2500])
  })

  it('no espera si ya ha pasado el intervalo', async () => {
    const { clock, limiter, starts, task } = setup()
    await limiter.schedule(task('a'))
    clock.advance(5000)
    await limiter.schedule(task('b'))
    expect(starts).toEqual([0, 5000])
  })

  it('una tarea que falla no detiene la cola ni cuenta menos para el límite', async () => {
    const { limiter, starts, task, clock } = setup()
    const failing = limiter.schedule(() => {
      starts.push(clock.now())
      return Promise.reject(new Error('fallo'))
    })
    const next = limiter.schedule(task('b'))
    await expect(failing).rejects.toThrow('fallo')
    await expect(next).resolves.toBe('b')
    expect(starts).toEqual([0, 1000])
  })
})
