import { useEffect, useState } from 'react'
import type { SongAiCost } from '@shared/ai/spend'

/**
 * Coste de IA de una ficha (`songs.getAiCost`, ADR 0006 D5), al día con
 * `ai.spendChanged`. `null` mientras carga. Si falla, se queda el último: es
 * un dato secundario y no merece un aviso.
 */
export function useSongAiCost(songId: string): SongAiCost | null {
  const [cost, setCost] = useState<{ songId: string; value: SongAiCost } | null>(null)

  useEffect(() => {
    // Solo vale la respuesta a la última petición.
    let latest = 0
    let cancelled = false
    async function load(): Promise<void> {
      const request = ++latest
      try {
        const result = await window.sona.songs.getAiCost({ id: songId })
        if (cancelled || request !== latest) return
        if (result.ok) setCost({ songId, value: result.value })
        else console.error('[ipc] songs:getAiCost', result.error.code)
      } catch (error: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:getAiCost rechazada', error)
      }
    }
    const unsubscribe = window.sona.ai.onSpendChanged(() => void load())
    void load()
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [songId])

  return cost?.songId === songId ? cost.value : null
}
