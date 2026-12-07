/**
 * Lectura de cantidades escritas por la usuaria (importes y tipos de cambio en
 * Ajustes › IA, SONA-31). Se acepta la coma y el punto como separador decimal
 * en los dos idiomas: en España se escribe "7,50", pero el teclado numérico
 * suele dar ".". No se aceptan separadores de miles, signos ni símbolos de
 * moneda: el campo ya dice la moneda en su etiqueta.
 */

const DECIMAL = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/

/**
 * Número escrito en un campo, o `null` si no es un número válido. El texto
 * vacío también es `null`: quien llama decide si vacío significa "sin valor".
 */
export function parseDecimalInput(text: string): number | null {
  const trimmed = text.trim()
  if (!DECIMAL.test(trimmed)) return null
  const value = Number(trimmed.replace(',', '.'))
  return Number.isFinite(value) ? value : null
}
