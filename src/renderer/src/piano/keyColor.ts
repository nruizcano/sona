import type { Hand } from '@shared/music/format'
import type { StageColors } from '../theme/colors'
import { PIANO_HIGHEST, PIANO_LOWEST } from './keyboardLayout'

/** Mano de una tecla activa; `none` si aún no tiene mano (lo que se toca en directo). */
export type KeyHand = Hand | 'none'

/**
 * Color de una nota sin mano: recorre los halos del grave al agudo, a lo largo
 * de las 88 teclas (decisión de la autora, SONA-67).
 */
function registerColor(midi: number, { fx: { glows }, handNone }: StageColors): string {
  const ratio = (midi - PIANO_LOWEST) / (PIANO_HIGHEST - PIANO_LOWEST)
  const position = Math.min(1, Math.max(0, ratio)) * (glows.length - 1)
  const from = glows[Math.floor(position)]
  const to = glows[Math.ceil(position)]
  if (from === undefined || to === undefined) return handNone
  const amount = Math.round((position % 1) * 100)
  return amount === 0 || from === to ? from : `color-mix(in oklab, ${to} ${amount}%, ${from})`
}

/** Color de la tecla y de la barra de una nota: el de su mano o, sin mano, el de su altura. */
export function keyColor(hand: KeyHand, midi: number, colors: StageColors): string {
  if (hand === 'none') return registerColor(midi, colors)
  return hand === 'right' ? colors.handRight : colors.handLeft
}
