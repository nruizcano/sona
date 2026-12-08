import { useEffect, useState } from 'react'

/**
 * Devuelve `value` cuando lleva `delayMs` sin cambiar. Al montar, devuelve el
 * valor actual sin esperar. Sirve para regiones `aria-live` que dependen de lo
 * que se escribe (p. ej. el número de resultados de una búsqueda): se anuncia
 * el resultado al dejar de escribir, no a cada tecla. A diferencia de
 * `useThrottledValue`, no publica el primer cambio enseguida.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    if (Object.is(value, debounced)) return
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, debounced, delayMs])

  return debounced
}
