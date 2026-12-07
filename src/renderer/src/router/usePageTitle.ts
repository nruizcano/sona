import { useEffect } from 'react'
import { APP_NAME } from '../appInfo'

/**
 * Título del documento por pantalla (ADR 0015 D5, WCAG 2.4.2): pone
 * `"{text} · Sona"`. Cada pantalla lo llama con su texto ya traducido; P3 y P4
 * le pasarán el nombre de la canción o del arreglo cuando lo tengan.
 */
export function usePageTitle(text: string): void {
  useEffect(() => {
    document.title = `${text} · ${APP_NAME}`
  }, [text])
}
