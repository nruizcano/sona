import * as z from 'zod'

/**
 * Gasto de IA (ADR 0006 D2, D3, D4, D8, D9 y D10; SONA-31, H-073). Contrato
 * compartido entre `main` (servicio del gasto, pasarela y ajustes) y el
 * renderer (Ajustes › IA, pantalla P7, y los avisos antes de una acción cara).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * Todo se guarda y se calcula en **USD** (la moneda de Anthropic); `main`
 * añade el equivalente en **EUR** con el tipo de cambio vigente para que la
 * interfaz no convierta (D10). Fechas en ISO 8601.
 */

/**
 * Tipos de acción de IA (`ai_usage.feature`). Igual que `AI_FEATURES` de
 * `src/main/db/schema.ts`, que no puede importar `@shared` (lo comprueba
 * `schema.test.ts`).
 */
export const AI_FEATURES = [
  'song.context',
  'song.chords',
  'song.structure',
  'song.fill',
  'song.facts',
  'normalize',
  'chat',
  'suggestion'
] as const
export type AiFeature = (typeof AI_FEATURES)[number]

/**
 * Modelos de Claude que usa Sona (ADR 0001 D6, ADR 0006). IDs exactos, sin
 * sufijo de fecha (comprobados en el tipo `Model` de `@anthropic-ai/sdk` 1.17.0):
 * - Sonnet 5.5: modelo por defecto (sugerencias, contexto, acordes).
 * - Haiku 5.5: extracción y normalización.
 * - Opus 5.5: solo bajo demanda ("piensa a fondo"); siempre es acción cara (D4).
 */
export const AI_MODELS = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  opus: 'claude-opus-5-5'
} as const
export type AiModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS]
export const AI_MODEL_IDS = Object.values(AI_MODELS) as [AiModelId, ...AiModelId[]]

// --- Cantidades ---------------------------------------------------------------

/** Límites razonables (frenan valores absurdos, no son reglas de negocio). */
const MAX_EUR = 100_000
const MAX_USD = 100_000
/** Longitud máxima de un prompt para estimar (muy por encima de cualquier acción real). */
export const MAX_ESTIMATE_PROMPT_CHARS = 2_000_000
/** Un tipo EUR→USD fuera de este rango es un error de tecleo. */
export const USD_PER_EUR_RANGE = { min: 0.5, max: 3 } as const

/** 1 € = X USD. */
export const UsdPerEurSchema = z
  .number()
  .finite()
  .min(USD_PER_EUR_RANGE.min)
  .max(USD_PER_EUR_RANGE.max)

/** Importe en euros estrictamente positivo (el límite mensual). */
export const PositiveEurSchema = z.number().finite().positive().max(MAX_EUR)
/** Importe en USD no negativo (umbral, saldo cargado). */
export const NonNegativeUsdSchema = z.number().finite().nonnegative().max(MAX_USD)

/** Un gasto o una estimación: número finito y no negativo, en la moneda que diga el campo. */
const Amount = z.number().finite().nonnegative()
/** Un saldo puede quedar negativo (se ha gastado más de lo que se indicó). */
const Balance = z.number().finite()

// --- Tipo de cambio (D8) ------------------------------------------------------

/**
 * De dónde sale el tipo de cambio:
 * - `ECB`: tipo de referencia diario del BCE.
 * - `manual`: el que fijó la autora en Ajustes (tiene prioridad).
 * - `default`: 1,08, si nunca se pudo consultar el BCE (aproximado).
 */
export const FX_SOURCES = ['ECB', 'manual', 'default'] as const
export type FxSource = (typeof FX_SOURCES)[number]

/** Tipo de cambio con su procedencia. */
export const FxRateSchema = z
  .object({
    /** 1 € = `usdPerEur` USD. */
    usdPerEur: UsdPerEurSchema,
    source: z.enum(FX_SOURCES),
    /**
     * Fecha del tipo: la de referencia del BCE (`AAAA-MM-DD`), la ISO en que se
     * fijó el manual, o `null` con el valor por defecto (o un manual sin fecha).
     */
    date: z.union([z.iso.date(), z.iso.datetime()]).nullable()
  })
  .refine((rate) => rate.source !== 'default' || rate.date === null, {
    message: 'el tipo por defecto no tiene fecha'
  })
export type FxRate = z.infer<typeof FxRateSchema>

// --- Ajustes (D2, D8 y D9) ----------------------------------------------------

/** Ajustes del gasto de IA (`ai:getSettings`, `ai:setSettings`). */
export const AiSpendSettingsSchema = z.object({
  /** `null` = sin límite (por defecto, H-073 CA2). */
  monthlyLimitEur: PositiveEurSchema.nullable(),
  /** Avisar antes de una acción cara (por defecto `true`, H-073 CA3). */
  warnExpensive: z.boolean(),
  /** Umbral de acción cara en USD (0,05 por defecto). */
  expensiveThresholdUsd: NonNegativeUsdSchema,
  /** Saldo cargado a mano (D9), o `null`. */
  creditLoadedUsd: NonNegativeUsdSchema.nullable(),
  /** Fecha (ISO UTC) en que se indicó el saldo cargado. */
  creditLoadedAt: z.iso.datetime().nullable(),
  /** Tipo manual (1 € = X USD), o `null` si se usa el del BCE. */
  manualUsdPerEur: UsdPerEurSchema.nullable(),
  /** Fecha (ISO UTC) en que se fijó el tipo manual. */
  manualSetAt: z.iso.datetime().nullable()
})
export type AiSpendSettings = z.infer<typeof AiSpendSettingsSchema>

/**
 * Parche de `ai:setSettings` (D10): solo los campos que cambian. `null` borra
 * el valor opcional (quitar el límite, el saldo cargado o el tipo manual). Las
 * fechas las pone `main`.
 */
export const AiSpendSettingsPatchSchema = z.strictObject({
  monthlyLimitEur: PositiveEurSchema.nullable().optional(),
  warnExpensive: z.boolean().optional(),
  expensiveThresholdUsd: NonNegativeUsdSchema.optional(),
  creditLoadedUsd: NonNegativeUsdSchema.nullable().optional(),
  manualUsdPerEur: UsdPerEurSchema.nullable().optional()
})
export type AiSpendSettingsPatch = z.infer<typeof AiSpendSettingsPatchSchema>

// --- Gasto del mes (D2, D9 y D10) ---------------------------------------------

/** Gasto del mes por `feature`, en USD (solo las que han gastado algo). */
export const AiSpendByFeatureSchema = z.partialRecord(z.enum(AI_FEATURES), Amount)

/** Gasto de IA (`ai:getSpend` y evento `ai:spendChanged`). */
export const AiSpendSchema = z.object({
  /** Gasto estimado del mes natural UTC en curso. */
  monthUsd: Amount,
  monthEur: Amount,
  /** Inicio del mes (ISO UTC). */
  monthStart: z.iso.datetime(),
  /** Límite mensual (`null` = sin límite) y su equivalente en USD con el tipo vigente. */
  limitEur: PositiveEurSchema.nullable(),
  limitUsd: Amount.nullable(),
  /**
   * Se ha llegado al límite (gasto del mes ≥ límite): la IA está en pausa
   * hasta el mes siguiente o hasta subir el límite (H-073 CA4). Antes de
   * llegar, una acción concreta también puede bloquearse si su peor caso no
   * cabe (`BUDGET_EXCEEDED`).
   */
  limitReached: z.boolean(),
  byFeature: AiSpendByFeatureSchema,
  /** Umbral de acción cara (D4 y D8): en USD (el ajuste) y su equivalente en euros. */
  expensiveThresholdUsd: NonNegativeUsdSchema,
  expensiveThresholdEur: Amount,
  /** Fecha de la tabla de precios con que se calculó el gasto. */
  pricingVersion: z.string().min(1),
  fx: FxRateSchema,
  /** Saldo estimado (D9) = cargado − gastado desde que se indicó; `null` si no se indicó. */
  estimatedBalanceUsd: Balance.nullable(),
  estimatedBalanceEur: Balance.nullable()
})
export type AiSpend = z.infer<typeof AiSpendSchema>

// --- Coste por ficha (D5) -------------------------------------------------------

/** Coste de IA de una canción (`songs:getAiCost`): «Coste de IA de esta ficha». */
export const SongAiCostSchema = z.object({
  /** Suma de todas sus llamadas, también las que se cobraron y no sirvieron. */
  totalUsd: Amount,
  totalEur: Amount,
  /** Llamadas correctas. */
  calls: z.int().nonnegative()
})
export type SongAiCost = z.infer<typeof SongAiCostSchema>

// --- Estimación previa (D3 y D4) ----------------------------------------------

/** Entrada de `ai:estimate`. */
export const AiEstimateInputSchema = z.strictObject({
  feature: z.enum(AI_FEATURES),
  /**
   * Longitud del prompt construido. Si no se conoce (la interfaz pide la
   * estimación antes de construirlo), `main` usa la típica de la acción.
   */
  promptChars: z.int().nonnegative().max(MAX_ESTIMATE_PROMPT_CHARS).optional(),
  /** Modelo distinto del de la acción (p. ej. Opus bajo demanda). */
  model: z.enum(AI_MODEL_IDS).optional()
})
export type AiEstimateInput = z.infer<typeof AiEstimateInputSchema>

/** Estimación previa de una acción (`ai:estimate`). */
export const AiCostEstimateSchema = z.object({
  /** Estimación típica (la del aviso, H-073 CA3). */
  typicalUsd: Amount,
  typicalEur: Amount,
  /** Peor caso (el que se compara con el límite). */
  worstCaseUsd: Amount,
  worstCaseEur: Amount,
  /** Acción cara (D4): búsqueda web, Opus o típica ≥ umbral. */
  expensive: z.boolean(),
  /** Si la típica sale de la mediana real de `ai_usage` (D3). */
  calibrated: z.boolean(),
  /**
   * Avisos activos (`warnExpensive`). La interfaz debe pedir confirmación
   * antes de la acción si `expensive && warnExpensive`; si no, la pasarela
   * responde `CONFIRMATION_REQUIRED`.
   */
  warnExpensive: z.boolean()
})
export type AiCostEstimate = z.infer<typeof AiCostEstimateSchema>
