/**
 * La forma de las hebras de luz que salen de una tecla (SONA-81): columnas que se
 * curvan poco a poco, con hebras irregulares que se cruzan. Son funciones puras: la
 * misma tecla en el mismo instante da siempre la misma curva.
 */

/** Número fijo entre 0 y 1, distinto para cada tecla y cada uso. */
function fixed(midi: number, salt: number): number {
  const value = Math.sin(midi * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/**
 * Cuánto se aparta la columna de su tecla a esa altura (0 en la tecla, 1 arriba).
 * La base no se mueve, y arriba se dobla despacio a un lado y a otro.
 */
export function columnBend(midi: number, height: number, time: number): number {
  const phase = fixed(midi, 1) * Math.PI * 2
  const pace = 0.45 + fixed(midi, 2) * 0.35
  const sway = Math.sin(time * pace + phase) * 58
  const curl = Math.sin(height * 3.4 - time * (pace + 0.5) + phase * 2) * 20
  return sway * height ** 1.7 + curl * height
}

export interface Strand {
  /** Altura de la punta, de 0 a 1. */
  readonly reach: number
  /** Grosor y luz, relativos a la hebra más viva. */
  readonly width: number
  readonly alpha: number
  /** Separación del centro de la columna a esa altura. */
  readonly offset: (height: number) => number
}

/** La hebra `index` de una tecla en ese instante. */
export function strandAt(midi: number, index: number, time: number): Strand {
  const at = (salt: number): number => fixed(midi, 10 + index * 7 + salt)
  const phase = at(0) * Math.PI * 2
  const waves = 3 + at(1) * 5
  const pace = 1.6 + at(2) * 2.2
  const spread = (at(3) - 0.5) * 56
  const swing = 5 + at(4) * 13
  // Cada una respira a su ritmo: más alta o más baja, más o menos viva.
  const breath = 0.5 + 0.5 * Math.sin(time * (0.7 + at(5)) + phase)
  return {
    reach: 0.75 + at(6) * 0.25 + breath * 0.15,
    width: 0.4 + at(3) * 0.6,
    alpha: 0.45 + breath * 0.35 + at(1) * 0.2,
    // Nacen repartidas a lo ancho de la tecla, no de un solo punto.
    offset: (height) =>
      (at(5) - 0.5) * 11 +
      spread * height ** 1.3 +
      swing *
        (0.25 + height) *
        (Math.sin(height * waves - time * pace + phase) - Math.sin(phase - time * pace)) *
        Math.min(1, height * 5)
  }
}
