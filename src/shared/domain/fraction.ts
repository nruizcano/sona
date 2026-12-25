/**
 * Fracciones exactas para posiciones y duraciones (ADR 0002 D2, regla 1), en
 * redondas: una negra es 1/4. Nunca coma flotante: tres corcheas de tresillo
 * (1/12 cada una) suman exactamente 1/4.
 */
export interface Fraction {
  /** Numerador. Lleva el signo. */
  n: number
  /** Denominador, siempre positivo. */
  d: number
}

function gcd(a: number, b: number): number {
  let [x, y] = [Math.abs(a), Math.abs(b)]
  while (y !== 0) [x, y] = [y, x % y]
  return x
}

/** Crea una fracción simplificada. Lanza si algo no es entero o el denominador es 0. */
export function fraction(n: number, d = 1): Fraction {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) {
    throw new RangeError(`Fracción no válida: ${n}/${d}`)
  }
  const divisor = gcd(n, d) * Math.sign(d)
  // `+ 0` evita el cero negativo, que no es igual a 0 en los tests ni en JSON.
  return { n: n / divisor + 0, d: d / divisor }
}

export const ZERO: Fraction = Object.freeze({ n: 0, d: 1 })

export function add(a: Fraction, b: Fraction): Fraction {
  return fraction(a.n * b.d + b.n * a.d, a.d * b.d)
}

export function subtract(a: Fraction, b: Fraction): Fraction {
  return fraction(a.n * b.d - b.n * a.d, a.d * b.d)
}

export function multiply(a: Fraction, b: Fraction): Fraction {
  return fraction(a.n * b.n, a.d * b.d)
}

export function divide(a: Fraction, b: Fraction): Fraction {
  return fraction(a.n * b.d, a.d * b.n)
}

/** Negativo si `a < b`, 0 si son iguales y positivo si `a > b`. */
export function compare(a: Fraction, b: Fraction): number {
  return a.n * b.d - b.n * a.d
}

export function equals(a: Fraction, b: Fraction): boolean {
  return compare(a, b) === 0
}

export function sum(values: Iterable<Fraction>): Fraction {
  let total = ZERO
  for (const value of values) total = add(total, value)
  return total
}
