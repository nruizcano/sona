import { expect, it } from 'vitest'
import { createPace } from './pace'

/** Un tramo a ese ritmo. Devuelve lo último que ha dicho. */
function run(pace: ReturnType<typeof createPace>, from: number, seconds: number, fps: number) {
  let state = pace(from)
  for (let index = 1; index <= seconds * fps; index++) state = pace(from + index / fps)
  return state
}

it('a 60 o 50 imágenes por segundo va bien', () => {
  expect(run(createPace(), 0, 5, 60)).toBe('ok')
  expect(run(createPace(), 0, 5, 50)).toBe('ok')
})

it('un segundo lento reduce, dos seguidos paran y uno bueno lo arregla', () => {
  const pace = createPace()
  expect(run(pace, 0, 1.2, 30)).toBe('reduce')
  expect(run(pace, 1.25, 1.5, 60)).toBe('ok')
  expect(run(pace, 10, 2.4, 30)).toBe('stop')
})

it('una pausa larga no cuenta como lentitud', () => {
  const pace = createPace()
  for (let time = 0; time < 20; time += 2) expect(run(pace, time, 0.5, 60)).toBe('ok')
})
