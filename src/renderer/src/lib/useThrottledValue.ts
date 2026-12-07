import { useEffect, useRef, useState } from 'react'

/**
 * Devuelve `value` como mucho una vez cada `intervalMs`: el primer cambio sale
 * enseguida y, si llegan más dentro del intervalo, solo el último, al acabarlo.
 * Sirve para regiones `aria-live` que cambian muy deprisa (p. ej. la última
 * nota tocada): el lector de pantalla no se satura y nunca se pierde el valor
 * final.
 */
export function useThrottledValue<T>(value: T, intervalMs: number): T {
  const [throttled, setThrottled] = useState(value)
  const lastUpdate = useRef(Number.NEGATIVE_INFINITY)
  const committed = useRef(value)

  useEffect(() => {
    // Sin cambios respecto a lo último publicado (también al montar): nada que hacer.
    if (Object.is(value, committed.current)) return
    const wait = Math.max(0, lastUpdate.current + intervalMs - Date.now())
    const timer = setTimeout(() => {
      lastUpdate.current = Date.now()
      committed.current = value
      setThrottled(value)
    }, wait)
    return () => clearTimeout(timer)
  }, [value, intervalMs])

  return throttled
}
