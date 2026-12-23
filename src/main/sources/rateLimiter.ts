/**
 * Cola de peticiones con un intervalo mínimo entre ellas (MusicBrainz: como
 * mucho 1 petición/s por IP, ADR 0001 D5).
 *
 * Las tareas se ejecutan **de una en una** y en orden de llegada; cada una
 * empieza como pronto `minIntervalMs` después de que empezara la anterior (y
 * nunca antes de que esta termine). Una tarea que falla no detiene la cola.
 *
 * Cada cliente crea **una** cola y la comparte entre todas sus operaciones, para
 * que el límite se cumpla aunque se busque y se consulte a la vez. Las lecturas
 * de caché no pasan por la cola.
 */

export interface RateLimiter {
  /** Encola la tarea y devuelve su resultado (o su error). */
  schedule<T>(task: () => Promise<T>): Promise<T>
}

export interface RateLimiterOptions {
  minIntervalMs: number
  /** Reloj en ms (los tests usan uno virtual). */
  now?: () => number
  /** Espera (los tests avanzan el reloj virtual en vez de esperar). */
  sleep?: (ms: number) => Promise<void>
}

export const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

export function createRateLimiter({
  minIntervalMs,
  now = Date.now,
  sleep = defaultSleep
}: RateLimiterOptions): RateLimiter {
  /** Final de la última tarea encolada (nunca se rechaza). */
  let tail: Promise<void> = Promise.resolve()
  let lastStart: number | undefined

  return {
    schedule<T>(task: () => Promise<T>): Promise<T> {
      const result = tail.then(async () => {
        if (lastStart !== undefined) {
          const wait = lastStart + minIntervalMs - now()
          if (wait > 0) await sleep(wait)
        }
        lastStart = now()
        return task()
      })
      tail = result.then(
        () => undefined,
        () => undefined
      )
      return result
    }
  }
}
