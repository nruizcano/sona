/** Más que esto no es un escalón del reloj: se ha parado o ha saltado. */
const JUMP = 0.05
const SMOOTHING = 0.1

/**
 * El reloj del audio avanza a escalones (un bloque de la tarjeta de sonido cada
 * vez) y dibujado se nota. Este sigue al de la pantalla, corregido poco a poco
 * para que no se separe del audio. Los dos van en segundos.
 */
export function createSmoothClock(audio: () => number, wall: () => number): () => number {
  let offset: number | null = null
  return () => {
    const now = wall()
    const target = audio() - now
    offset =
      offset === null || Math.abs(target - offset) > JUMP
        ? target
        : offset + (target - offset) * SMOOTHING
    return now + offset
  }
}
