/** Menos de 45 imágenes por segundo: el equipo no llega. Una pantalla de 50 Hz sí vale. */
const SLOW_FRAME = 1 / 45
/** Un hueco así no es lentitud: la ventana estaba oculta o no había nada que mover. */
const GAP = 0.25

/**
 * Vigila el ritmo de la cascada mágica (ADR 0014 D13), segundo a segundo.
 * Devuelve `reduce` tras uno lento, `stop` tras dos seguidos y `ok` si va bien.
 */
export function createPace(): (now: number) => 'ok' | 'reduce' | 'stop' {
  let last: number | null = null
  let elapsed = 0
  let frames = 0
  let slowSeconds = 0
  return (now) => {
    const gap = last === null ? Infinity : now - last
    last = now
    if (gap > GAP) {
      elapsed = 0
      frames = 0
    } else {
      elapsed += gap
      frames += 1
      if (elapsed >= 1) {
        slowSeconds = elapsed / frames > SLOW_FRAME ? slowSeconds + 1 : 0
        elapsed = 0
        frames = 0
      }
    }
    return slowSeconds === 0 ? 'ok' : slowSeconds === 1 ? 'reduce' : 'stop'
  }
}
