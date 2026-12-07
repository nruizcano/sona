/**
 * Tipo de cambio EUR → USD para mostrar el gasto en euros y aplicar el límite
 * mensual (ADR 0006 D8).
 *
 * Prioridad:
 * 1. **Manual** (`fx.manualUsdPerEur`), si la autora lo ha fijado en Ajustes.
 * 2. **BCE**: tipo de referencia diario de
 *    `https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml`. Una
 *    petición `GET` anónima, sin parámetros, con el `User-Agent` genérico de
 *    Sona y **sin ningún dato personal**. Se consulta como mucho una vez al día
 *    y solo cuando hace falta (al calcular el gasto o el límite, no al arrancar):
 *    la respuesta va a `api_cache` 24 h y el último tipo se guarda en `settings`
 *    (`fx.ecbUsdPerEur`, `fx.ecbDate`, `fx.ecbFetchedAt`).
 * 3. Sin conexión o si el BCE falla: el **último tipo del BCE guardado** (con su
 *    fecha, que delata que es antiguo).
 * 4. Si nunca hubo: **1,08** marcado como `default` (aproximado).
 *
 * Tras un fallo no se reintenta en una hora (para no esperar al tiempo máximo
 * en cada cálculo sin conexión). Las peticiones simultáneas se unen en una.
 * El `fetch` se inyecta: en los tests nunca hay red.
 */
import * as z from 'zod'
import type { FetchLike } from '../sources/http'
import { buildCacheKey, type ApiCache } from '../sources/cache'
import type { SettingsStore } from '../settings/store'
import { AI_SPEND_SETTING_KEYS, UsdPerEurSchema } from './spendSettings'

export const ECB_DAILY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'
/** Valor inicial si nunca se ha podido consultar el BCE (ADR 0006 D8). */
export const DEFAULT_USD_PER_EUR = 1.08
export const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000
export const FX_RETRY_AFTER_FAILURE_MS = 60 * 60 * 1000
export const FX_TIMEOUT_MS = 8_000

export const FX_SETTING_KEYS = {
  ecbUsdPerEur: 'fx.ecbUsdPerEur',
  ecbDate: 'fx.ecbDate',
  ecbFetchedAt: 'fx.ecbFetchedAt'
} as const

export type FxSource = 'ECB' | 'manual' | 'default'

export interface FxRate {
  /** 1 € = `usdPerEur` USD. */
  usdPerEur: number
  source: FxSource
  /**
   * Fecha del tipo: la de referencia del BCE (`AAAA-MM-DD`), la ISO en que se
   * fijó el manual, o `null` con el valor por defecto.
   */
  date: string | null
}

export interface FxService {
  /** Tipo vigente; puede consultar el BCE (como mucho una vez al día). Nunca lanza. */
  getRate(): Promise<FxRate>
  /** Tipo vigente **sin red**: manual, último del BCE guardado o por defecto. */
  peekRate(): FxRate
}

export interface FxLogger {
  warn: (message: string) => void
}

export interface FxServiceDeps {
  store: SettingsStore
  cache: ApiCache
  fetch: FetchLike
  userAgent: string
  now?: () => Date
  timeoutMs?: number
  logger?: FxLogger
}

const EcbDailySchema = z.object({
  usdPerEur: UsdPerEurSchema,
  date: z.iso.date()
})
type EcbDaily = z.infer<typeof EcbDailySchema>

const CACHE_KEY = buildCacheKey('ECB', 'eurofxref-daily', {})

/**
 * Extrae el tipo USD y su fecha del XML diario del BCE (`<Cube time='…'>` y
 * `<Cube currency='USD' rate='…'/>`). `undefined` si no está o no es válido.
 * Sin dependencias de XML: el formato es estable desde hace años y solo se
 * leen dos atributos.
 */
export function parseEcbDailyXml(xml: string): EcbDaily | undefined {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1]
  const rate = /<Cube\s+currency=['"]USD['"]\s+rate=['"]([0-9]+(?:\.[0-9]+)?)['"]/.exec(xml)?.[1]
  if (date === undefined || rate === undefined) return undefined
  const parsed = EcbDailySchema.safeParse({ usdPerEur: Number(rate), date })
  return parsed.success ? parsed.data : undefined
}

export function createFxService(deps: FxServiceDeps): FxService {
  const { store, cache, fetch, userAgent } = deps
  const now = deps.now ?? (() => new Date())
  const timeoutMs = deps.timeoutMs ?? FX_TIMEOUT_MS
  const logger: FxLogger = deps.logger ?? console

  let lastFailureAt: number | undefined
  let inFlight: Promise<EcbDaily | undefined> | undefined

  const manualRate = (): FxRate | undefined => {
    const parsed = UsdPerEurSchema.safeParse(
      Number(store.get(AI_SPEND_SETTING_KEYS.manualUsdPerEur) ?? Number.NaN)
    )
    if (!parsed.success) return undefined
    return {
      usdPerEur: parsed.data,
      source: 'manual',
      date: store.get(AI_SPEND_SETTING_KEYS.manualSetAt) ?? null
    }
  }

  const storedEcbRate = (): FxRate | undefined => {
    const parsed = EcbDailySchema.safeParse({
      usdPerEur: Number(store.get(FX_SETTING_KEYS.ecbUsdPerEur) ?? Number.NaN),
      date: store.get(FX_SETTING_KEYS.ecbDate)
    })
    return parsed.success
      ? { usdPerEur: parsed.data.usdPerEur, source: 'ECB', date: parsed.data.date }
      : undefined
  }

  const offlineRate = (): FxRate =>
    manualRate() ??
    storedEcbRate() ?? { usdPerEur: DEFAULT_USD_PER_EUR, source: 'default', date: null }

  const fetchEcb = async (): Promise<EcbDaily | undefined> => {
    let response: Response
    try {
      response = await fetch(ECB_DAILY_URL, {
        method: 'GET',
        headers: { Accept: 'application/xml, text/xml', 'User-Agent': userAgent },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs)
      })
    } catch {
      logger.warn('[fx] No se ha podido consultar el tipo de cambio del BCE (sin conexión)')
      return undefined
    }
    if (!response.ok) {
      logger.warn(`[fx] El BCE ha respondido HTTP ${String(response.status)}`)
      return undefined
    }
    let text: string
    try {
      text = await response.text()
    } catch {
      logger.warn('[fx] La respuesta del BCE se ha cortado')
      return undefined
    }
    const daily = parseEcbDailyXml(text)
    if (!daily) logger.warn('[fx] La respuesta del BCE no tiene un tipo USD válido')
    return daily
  }

  const refresh = async (): Promise<EcbDaily | undefined> => {
    const daily = await fetchEcb()
    const at = now()
    if (!daily) {
      lastFailureAt = at.getTime()
      return undefined
    }
    lastFailureAt = undefined
    try {
      cache.set(CACHE_KEY, 'ECB', daily, at, FX_CACHE_TTL_MS)
      store.set({
        [FX_SETTING_KEYS.ecbUsdPerEur]: String(daily.usdPerEur),
        [FX_SETTING_KEYS.ecbDate]: daily.date,
        [FX_SETTING_KEYS.ecbFetchedAt]: at.toISOString()
      })
    } catch {
      // Sin BD: el tipo vale para esta vez.
      logger.warn('[fx] No se ha podido guardar el tipo de cambio')
    }
    return daily
  }

  return {
    peekRate: offlineRate,

    async getRate() {
      const manual = manualRate()
      if (manual) return manual

      try {
        const hit = cache.get(CACHE_KEY)
        const cached = hit ? EcbDailySchema.safeParse(hit.response) : undefined
        if (cached?.success) {
          return { usdPerEur: cached.data.usdPerEur, source: 'ECB', date: cached.data.date }
        }
      } catch {
        // Caché no disponible: se intenta la red.
      }

      const recentlyFailed =
        lastFailureAt !== undefined && now().getTime() - lastFailureAt < FX_RETRY_AFTER_FAILURE_MS
      if (!recentlyFailed) {
        inFlight ??= refresh().finally(() => {
          inFlight = undefined
        })
        const daily = await inFlight
        if (daily) return { usdPerEur: daily.usdPerEur, source: 'ECB', date: daily.date }
      }
      return offlineRate()
    }
  }
}

/** Convierte USD a EUR con un tipo (1 € = `usdPerEur` USD). */
export function usdToEur(usd: number, rate: Pick<FxRate, 'usdPerEur'>): number {
  return usd / rate.usdPerEur
}

/** Convierte EUR a USD con un tipo. */
export function eurToUsd(eur: number, rate: Pick<FxRate, 'usdPerEur'>): number {
  return eur * rate.usdPerEur
}
