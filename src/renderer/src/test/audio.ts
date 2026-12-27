import { vi } from 'vitest'
import type { AudioEngine, SoundNote } from '../audio/engine'

/** Piano falso: el reloj lo mueve el test y las notas se apuntan. */
export function createFakeEngine() {
  let time = 100
  const tasks = new Set<() => void>()
  const played: SoundNote[] = []
  const engine = {
    load: vi.fn(() => Promise.resolve()),
    now: () => time,
    heard: () => time,
    play: vi.fn((note: SoundNote) => {
      played.push(note)
    }),
    silence: vi.fn(),
    every: (_seconds: number, task: () => void) => {
      tasks.add(task)
      return () => tasks.delete(task)
    }
  } satisfies AudioEngine
  return {
    engine,
    /** Lo programado desde la última vez que se miró. */
    taken: () => played.splice(0),
    running: () => tasks.size > 0,
    /** Pasa el tiempo, con sus avisos cada 50 ms. */
    advance: (seconds: number) => {
      const end = time + seconds
      while (time < end - 1e-9) {
        time = Math.min(end, time + 0.05)
        for (const task of [...tasks]) task()
      }
    }
  }
}
