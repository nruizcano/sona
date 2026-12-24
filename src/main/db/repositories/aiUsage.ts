/**
 * Repositorio de `ai_usage` (ADR 0006 D2): una fila por llamada a Claude con
 * sus tokens y su coste en USD. Lo escribe solo la pasarela de IA
 * (`src/main/ai/gateway.ts`) y lo leen el gasto del mes, el coste por ficha y
 * el recalibrado de las estimaciones.
 *
 * Las fechas son ISO 8601 UTC en texto: comparar cadenas equivale a comparar
 * fechas, así que los rangos se filtran con `>=` y `<`.
 */
import { and, desc, eq, gt, gte, lt, sql, sum } from 'drizzle-orm'
import type { SonaDatabase } from '../client'
import {
  aiUsage,
  songs,
  type AI_FEATURES,
  type AI_USAGE_STATUSES,
  type DB_LOCALES
} from '../schema'

type AiFeature = (typeof AI_FEATURES)[number]

export interface AiUsageRecord {
  feature: AiFeature
  songId: string | null
  model: string
  inputTokens: number
  outputTokens: number
  cacheWrite5mTokens: number
  cacheWrite1hTokens: number
  cacheReadTokens: number
  webSearchRequests: number
  costUsd: number
  pricingVersion: string
  status: (typeof AI_USAGE_STATUSES)[number]
  locale: (typeof DB_LOCALES)[number]
}

export interface AiUsageRepository {
  /**
   * Guarda una llamada y devuelve su id. Si `songId` ya no existe (la canción
   * se borró mientras se esperaba la respuesta), se guarda sin canción: el
   * gasto no se pierde.
   */
  insert(record: AiUsageRecord): string
  /** Suma de `cost_usd` en `[fromIso, toIso)`. */
  sumCostBetween(fromIso: string, toIso: string): number
  /** Suma por `feature` en `[fromIso, toIso)` (solo las que tienen filas). */
  sumCostByFeatureBetween(fromIso: string, toIso: string): Partial<Record<AiFeature, number>>
  /** Suma de `cost_usd` desde `fromIso` (incluido). */
  sumCostSince(fromIso: string): number
  /** Coste total de una canción y número de llamadas correctas (`status = 'ok'`). */
  songCost(songId: string): { totalUsd: number; calls: number }
  /**
   * Costes de las últimas `limit` llamadas correctas de una `feature` (y de un
   * idioma, si se indica), de la más reciente a la más antigua. Con
   * `webSearch`, solo las que buscaron en internet: las de antes de que la acción
   * buscara costaban mucho menos y falsearían la mediana (SONA-56).
   */
  recentCosts(
    feature: AiFeature,
    options: { locale?: AiUsageRecord['locale']; webSearch?: boolean; limit: number }
  ): number[]
}

export interface AiUsageRepositoryOptions {
  now?: () => Date
}

const toNumber = (value: string | number | null | undefined): number => {
  const number = typeof value === 'string' ? Number(value) : (value ?? 0)
  return Number.isFinite(number) ? number : 0
}

export function createAiUsageRepository(
  db: SonaDatabase,
  { now = () => new Date() }: AiUsageRepositoryOptions = {}
): AiUsageRepository {
  return {
    insert(record) {
      return db.transaction((tx) => {
        let songId = record.songId
        if (songId !== null) {
          const exists = tx.select({ id: songs.id }).from(songs).where(eq(songs.id, songId)).get()
          if (!exists) songId = null
        }
        const row = tx
          .insert(aiUsage)
          .values({ ...record, songId, createdAt: now().toISOString() })
          .returning({ id: aiUsage.id })
          .get()
        return row.id
      })
    },

    sumCostBetween(fromIso, toIso) {
      const row = db
        .select({ total: sum(aiUsage.costUsd) })
        .from(aiUsage)
        .where(and(gte(aiUsage.createdAt, fromIso), lt(aiUsage.createdAt, toIso)))
        .get()
      return toNumber(row?.total)
    },

    sumCostByFeatureBetween(fromIso, toIso) {
      const rows = db
        .select({ feature: aiUsage.feature, total: sum(aiUsage.costUsd) })
        .from(aiUsage)
        .where(and(gte(aiUsage.createdAt, fromIso), lt(aiUsage.createdAt, toIso)))
        .groupBy(aiUsage.feature)
        .all()
      const result: Partial<Record<AiFeature, number>> = {}
      for (const row of rows) result[row.feature] = toNumber(row.total)
      return result
    },

    sumCostSince(fromIso) {
      const row = db
        .select({ total: sum(aiUsage.costUsd) })
        .from(aiUsage)
        .where(gte(aiUsage.createdAt, fromIso))
        .get()
      return toNumber(row?.total)
    },

    songCost(songId) {
      const row = db
        .select({
          total: sum(aiUsage.costUsd),
          calls: sql<number>`coalesce(sum(case when ${aiUsage.status} = 'ok' then 1 else 0 end), 0)`
        })
        .from(aiUsage)
        .where(eq(aiUsage.songId, songId))
        .get()
      return { totalUsd: toNumber(row?.total), calls: toNumber(row?.calls) }
    },

    recentCosts(feature, { locale, webSearch, limit }) {
      const conditions = [eq(aiUsage.feature, feature), eq(aiUsage.status, 'ok')]
      if (locale !== undefined) conditions.push(eq(aiUsage.locale, locale))
      if (webSearch) conditions.push(gt(aiUsage.webSearchRequests, 0))
      return db
        .select({ cost: aiUsage.costUsd })
        .from(aiUsage)
        .where(and(...conditions))
        .orderBy(desc(aiUsage.createdAt))
        .limit(limit)
        .all()
        .map((row) => row.cost)
    }
  }
}
