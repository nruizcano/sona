/// <reference lib="es2025.intl" />
import type { Locale } from '@shared/i18n/locales'
import { useLocale } from './useLocale'

/**
 * Formatos con `Intl` en el idioma efectivo (ADR 0012 D7). Todo número, fecha,
 * moneda, lista o unidad visible pasa por aquí, nunca por `toLocaleString()`
 * (prohibido por ESLint en el renderer) ni a mano.
 */
export interface Formatters {
  readonly locale: Locale
  /** Euros: "0,15 €" / "€0.15". */
  readonly eur: (amount: number) => string
  /** Dólares con código (el símbolo `$` es ambiguo): "0,15 USD" / "USD 0.15". */
  readonly usd: (amount: number) => string
  /** Número: "1234", "12.345" / "1,234". */
  readonly number: (value: number, options?: Intl.NumberFormatOptions) => string
  /** Porcentaje a partir de una fracción (0.8): "80 %" / "80%". */
  readonly percent: (fraction: number) => string
  /** Fecha media: "4 dic 2026" / "4 Dec 2026", en la zona horaria del sistema. */
  readonly date: (iso: string) => string
  /** Fecha y hora: "4 dic 2026, 10:15" / "4 Dec 2026, 10:15", en la zona horaria del sistema. */
  readonly dateTime: (iso: string) => string
  /** Fecha numérica: "04/12/2026". */
  readonly dateNumeric: (iso: string) => string
  /** Tiempo relativo: "ayer" / "yesterday". `now` solo para tests. */
  readonly relative: (iso: string, now?: Date) => string
  /** Duración de una grabación: "0:03:05". */
  readonly duration: (ms: number) => string
  /** Duración de una canción, sin horas si no llega a una: "3:05", "1:02:03". */
  readonly trackLength: (ms: number) => string
  /** La misma duración en palabras, para lectores de pantalla: "3 minutos y 5 segundos". */
  readonly trackLengthLong: (ms: number) => string
  /** Lista: "A, B y C" / "A, B and C". */
  readonly list: (items: readonly string[]) => string
  /** Tamaño de fichero: "1,5 MB" / "1.5 MB" (múltiplos de 1000, como las unidades del SI). */
  readonly fileSize: (bytes: number) => string
  /** Comparador para ordenar textos ("Álbum" junto a "abeto"). */
  readonly compare: (a: string, b: string) => number
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1]
]

const FILE_SIZE_UNITS: readonly [string, number][] = [
  ['gigabyte', 1e9],
  ['megabyte', 1e6],
  ['kilobyte', 1e3],
  ['byte', 1]
]

/** Milisegundos en horas, minutos y segundos (redondeando al segundo). */
function splitDuration(ms: number): { hours: number; minutes: number; seconds: number } {
  const total = Math.max(0, Math.round(ms / 1000))
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60
  }
}

/** Crea los formateadores de un idioma (puro: sin React). */
export function createFormatters(locale: Locale): Formatters {
  const eur = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' })
  const usd = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'code'
  })
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent' })
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const dateNumeric = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const duration = new Intl.DurationFormat(locale, { style: 'digital' })
  const trackLength = new Intl.DurationFormat(locale, { style: 'digital', hoursDisplay: 'auto' })
  const trackLengthLong = new Intl.DurationFormat(locale, { style: 'long' })
  // Con todo a cero, el estilo largo no muestra nada: se fuerzan los segundos.
  const zeroLength = new Intl.DurationFormat(locale, { style: 'long', secondsDisplay: 'always' })
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  const collator = new Intl.Collator(locale, { sensitivity: 'base' })
  const fileSizeFormats = new Map(
    FILE_SIZE_UNITS.map(([unit]) => [
      unit,
      new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: 1 })
    ])
  )

  return {
    locale,
    eur: (amount) => eur.format(amount),
    usd: (amount) => usd.format(amount),
    number: (value, options) =>
      options ? new Intl.NumberFormat(locale, options).format(value) : number.format(value),
    percent: (fraction) => percent.format(fraction),
    date: (iso) => date.format(new Date(iso)),
    dateTime: (iso) => dateTime.format(new Date(iso)),
    dateNumeric: (iso) => dateNumeric.format(new Date(iso)),
    relative(iso, now = new Date()) {
      const seconds = (Date.parse(iso) - now.getTime()) / 1000
      for (const [unit, size] of RELATIVE_UNITS) {
        if (Math.abs(seconds) >= size || unit === 'second') {
          return relative.format(Math.round(seconds / size), unit)
        }
      }
      return relative.format(0, 'second')
    },
    duration: (ms) => duration.format(splitDuration(ms)),
    trackLength(ms) {
      const parts = splitDuration(ms)
      // El estilo digital rellena los minutos a dos cifras ("03:05"); sin
      // horas, los minutos van sin cero delante ("3:05").
      return trackLength
        .formatToParts(parts)
        .map((part) =>
          parts.hours === 0 && 'unit' in part && part.unit === 'minute'
            ? number.format(parts.minutes)
            : part.value
        )
        .join('')
    },
    trackLengthLong(ms) {
      const parts = splitDuration(ms)
      return parts.hours + parts.minutes + parts.seconds === 0
        ? zeroLength.format(parts)
        : trackLengthLong.format(parts)
    },
    list: (items) => list.format(items),
    fileSize(bytes) {
      const [unit, size] = FILE_SIZE_UNITS.find(([, size]) => bytes >= size) ?? ['byte', 1]
      return (fileSizeFormats.get(unit) ?? number).format(bytes / size)
    },
    compare: (a, b) => collator.compare(a, b)
  }
}

const cache = new Map<Locale, Formatters>()

/** Formateadores de un idioma, creados una sola vez. */
export function getFormatters(locale: Locale): Formatters {
  let formatters = cache.get(locale)
  if (!formatters) {
    formatters = createFormatters(locale)
    cache.set(locale, formatters)
  }
  return formatters
}

/** Formateadores del idioma efectivo; cambian al cambiar de idioma. */
export function useFormatters(): Formatters {
  return getFormatters(useLocale())
}
