import { useEffect } from 'react'
import { APP_NAME } from '../appInfo'

/**
 * Título del documento por pantalla (ADR 0015 D5, WCAG 2.4.2): pone
 * `"{text} · Sona"`. Cada pantalla lo llama con su texto ya traducido; P3 y P4
 * le pasarán el nombre de la canción o del arreglo cuando lo tengan. Con `null`
 * no lo toca: el título lo pone otra (la ficha abierta junto a la librería).
 */
export function usePageTitle(text: string | null): void {
  useEffect(() => {
    if (text !== null) document.title = `${text} · ${APP_NAME}`
  }, [text])
}
