/**
 * Tipos de acción de IA (ADR 0006 D1 paso 4 y D4): para cada `feature` de
 * `ai_usage`, el modelo, el `max_tokens`, el esfuerzo, las herramientas del
 * servidor y si usa la caché de *prompts*.
 *
 * Aquí **no hay prompts**: están en `prompts/` (contexto, acordes, rellenar, datos musicales). Los valores son iniciales; los ajustará cada ticket con el uso
 * real (el contador de `ai_usage` dirá cuánto gasta cada una).
 *
 * Reglas de la API para estos modelos (ticket SONA-30, no se pueden saltar):
 * - Sin `thinking`: el pensamiento adaptativo es el de por defecto y
 *   `{ type: 'disabled' }` da 400 en Sonnet 5.5. El esfuerzo se fija con
 *   `output_config.effort`.
 * - Sin `temperature`, `top_p`, `top_k` ni *prefill* de asistente (400).
 * - Sin `tool_choice` forzado (400 en Sonnet 5.5): se usa `auto` (el de por
 *   defecto) o salida estructurada.
 * - `max_tokens` incluye el pensamiento: no se pone demasiado bajo, o la
 *   respuesta se corta (`stop_reason = 'max_tokens'`).
 */
import type { AiFeature } from '@shared/ai/spend'
import { AI_MODELS, type AiModelId } from './models'

export type { AiFeature }

export type AiEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** Búsqueda web del servidor (`web_search_20260209`). */
export const WEB_SEARCH_TOOL_TYPE = 'web_search_20260209'

/**
 * Lectura de páginas del servidor (SONA-56). La versión básica, sin filtrado con
 * ejecución de código; el tamaño lo limita `maxContentTokens`.
 */
export const WEB_FETCH_TOOL_TYPE = 'web_fetch_20250910'

/** Usos máximos de la búsqueda web en la ficha (ADR 0006 D1 y D5). */
export const DEFAULT_WEB_SEARCH_MAX_USES = 3

export interface AiActionSpec {
  feature: AiFeature
  model: AiModelId
  maxTokens: number
  /** Esfuerzo explícito (`output_config.effort`). */
  effort: AiEffort
  /** Búsqueda web con su límite duro de usos (ADR 0006 D1 paso 4). */
  webSearch?: { maxUses: number }
  /**
   * Abrir páginas de los resultados, con límite de usos y de tokens por página
   * (SONA-56). Solo con `webSearch`: la herramienta no abre direcciones que no
   * hayan salido antes. No tiene más coste que los tokens leídos.
   */
  webFetch?: { maxUses: number; maxContentTokens: number }
  /**
   * Si el bloque común (`sharedPrefix` de la petición) lleva `cache_control`
   * de 5 min (ADR 0006 D6). Solo donde dos llamadas seguidas comparten un
   * prefijo grande.
   */
  promptCache: boolean
  /**
   * Cara siempre, aunque la estimación no llegue al umbral (ADR 0006 D4:
   * "rellenar la ficha con IA"). La búsqueda web y Opus ya lo son por sí mismos.
   */
  alwaysExpensive?: boolean
  /**
   * Longitud típica del prompt construido, en caracteres: la usa la estimación
   * cuando aún no se conoce el prompt (`ai:estimate` desde la interfaz, SONA-31).
   */
  typicalPromptChars: number
}

/**
 * Acciones de IA. `satisfies` obliga a declarar todas las `feature` de
 * `ai_usage`: si se añade una al esquema, esto no compila hasta definirla.
 */
export const AI_ACTIONS = {
  // Contexto de la canción con búsqueda web (H-035). Cara (D4).
  'song.context': {
    feature: 'song.context',
    model: AI_MODELS.sonnet,
    maxTokens: 8_000,
    effort: 'medium',
    webSearch: { maxUses: DEFAULT_WEB_SEARCH_MAX_USES },
    promptCache: true,
    typicalPromptChars: 6_000
  },
  // Acordes por secciones (H-033) y ámbito (H-037), buscados en internet
  // (SONA-56): los extractos no suelen traer los acordes, así que puede abrir
  // páginas. Límites de la prueba de SONA-53. Cara (D4).
  'song.chords': {
    feature: 'song.chords',
    model: AI_MODELS.sonnet,
    maxTokens: 10_000,
    effort: 'medium',
    webSearch: { maxUses: DEFAULT_WEB_SEARCH_MAX_USES },
    webFetch: { maxUses: 3, maxContentTokens: 8_000 },
    promptCache: false,
    typicalPromptChars: 8_000
  },
  'song.structure': {
    feature: 'song.structure',
    model: AI_MODELS.sonnet,
    maxTokens: 6_000,
    effort: 'medium',
    promptCache: true,
    typicalPromptChars: 6_000
  },
  // Rellenar la ficha de una canción introducida a mano (H-022 CA2). Cara (D4).
  'song.fill': {
    feature: 'song.fill',
    model: AI_MODELS.sonnet,
    // Más que el contexto: incluye además los acordes y los datos básicos.
    maxTokens: 12_000,
    effort: 'medium',
    webSearch: { maxUses: DEFAULT_WEB_SEARCH_MAX_USES },
    promptCache: false,
    alwaysExpensive: true,
    typicalPromptChars: 7_000
  },
  // Tonalidad, tempo y compás que no tienen las fuentes (SONA-52). Cara (D4).
  'song.facts': {
    feature: 'song.facts',
    model: AI_MODELS.sonnet,
    // La respuesta son tres líneas: el margen es para el pensamiento.
    maxTokens: 5_000,
    effort: 'medium',
    webSearch: { maxUses: DEFAULT_WEB_SEARCH_MAX_USES },
    promptCache: false,
    typicalPromptChars: 4_500
  },
  // Normalizar o desambiguar metadatos: extracción con Haiku y esfuerzo bajo.
  normalize: {
    feature: 'normalize',
    model: AI_MODELS.haiku,
    maxTokens: 2_048,
    effort: 'low',
    promptCache: false,
    typicalPromptChars: 4_000
  },
  // F3: la ficha y la partitura van en un prefijo cacheado (D6).
  chat: {
    feature: 'chat',
    model: AI_MODELS.sonnet,
    maxTokens: 8_000,
    effort: 'high',
    promptCache: true,
    typicalPromptChars: 40_000
  },
  suggestion: {
    feature: 'suggestion',
    model: AI_MODELS.sonnet,
    maxTokens: 8_000,
    effort: 'high',
    promptCache: true,
    typicalPromptChars: 20_000
  }
} as const satisfies { [F in AiFeature]: AiActionSpec & { feature: F } }

export function getActionSpec(feature: AiFeature): AiActionSpec {
  return AI_ACTIONS[feature]
}

/**
 * Si se pide el *fallback* del servidor ante un rechazo (`fallbacks: 'default'`
 * con la beta `server-side-fallback-2026-07-01`): por defecto, solo con
 * Sonnet 5.5 (ticket SONA-30).
 */
export function usesServerFallback(model: string): boolean {
  return model === AI_MODELS.sonnet
}

/** Beta del *fallback* del servidor (comprobada en `AnthropicBeta` del SDK 1.17.0). */
export const SERVER_FALLBACK_BETA = 'server-side-fallback-2026-07-01'
