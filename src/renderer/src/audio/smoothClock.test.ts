import { expect, it } from 'vitest'
import { createSmoothClock } from './smoothClock'

it('avanza sin escalones y sin separarse del audio', () => {
  let wall = 0
  // El audio avanza de 10 en 10 ms.
  const clock = createSmoothClock(
    () => 5 + Math.floor(wall * 100) / 100,
    () => wall
  )
  let before = clock()
  for (let frame = 1; frame < 200; frame++) {
    wall = frame * 0.004
    const now = clock()
    expect(now).toBeGreaterThan(before)
    expect(now - before).toBeLessThan(0.006)
    expect(Math.abs(now - (5 + wall))).toBeLessThan(0.012)
    before = now
  }
})

it('si el audio se para o salta, lo sigue en el acto', () => {
  let wall = 0
  let audio = 0
  const clock = createSmoothClock(
    () => audio,
    () => wall
  )
  clock()
  wall = 10
  expect(clock()).toBe(0)
  audio = 3
  expect(clock()).toBe(3)
})
