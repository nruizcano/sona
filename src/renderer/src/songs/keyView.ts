import { createContext, useContext } from 'react'
import type { LibraryArrangement } from '@shared/domain/library'
import {
  keysOfMode,
  sameMode,
  spellInKey,
  transpositionBetween,
  type Transposition
} from '@shared/music'
import type { KeyValue, PitchSpelling } from '@shared/music/format'
import { defaultSpelling } from '../piano/defaultSpelling'

/**
 * «Ver en» (P3; SONA-39, H-038): en qué tonalidad se ven los acordes y el
 * ámbito. Solo cambia la vista: la elección vive en la pantalla, y ni se guarda
 * ni se envía a `main`.
 */

/** Valor del selector: `original`, `arrangement:<id>` o `key:<tónica>:<modo>`. */
export const ORIGINAL_VIEW = 'original'
export const arrangementChoice = (id: string): string => `arrangement:${id}`
export const keyChoice = ({ tonic, mode }: KeyValue): string => `key:${tonic}:${mode}`

export type KeyView =
  | { status: 'original' }
  | { status: 'transposed'; transposition: Transposition }
  /** El arreglo está en otro modo: no se transporta (`ficha.md` §6.2), se ve la original. */
  | { status: 'differentMode'; name: string; key: KeyValue }

function isSameKey(a: KeyValue, b: KeyValue): boolean {
  return a.tonic === b.tonic && sameMode(a.mode, b.mode)
}

/** Las demás tonalidades del modo de la original. */
export function otherKeys(original: KeyValue): KeyValue[] {
  return keysOfMode(original.mode).filter(({ tonic }) => tonic !== original.tonic)
}

/**
 * Qué se ve con una elección, o `null` si ya no vale: se ha quitado o cambiado
 * de modo la tonalidad original, o el arreglo ya no está. Se calcula siempre
 * con los datos de ahora, así que nunca se transporta desde una original antigua.
 */
export function resolveKeyView(
  choice: string,
  original: KeyValue | null,
  arrangements: readonly LibraryArrangement[]
): KeyView | null {
  if (choice === ORIGINAL_VIEW) return { status: 'original' }
  if (!original) return null
  const arrangement = arrangements.find(({ id }) => arrangementChoice(id) === choice)
  const key = arrangement?.key ?? otherKeys(original).find((other) => keyChoice(other) === choice)
  if (!key) return null
  if (isSameKey(key, original)) return { status: 'original' }
  const transposition = transpositionBetween(original, key)
  if (transposition) return { status: 'transposed', transposition }
  return arrangement ? { status: 'differentMode', name: arrangement.name, key } : null
}

/** Lo que necesitan las secciones para pintarse en la tonalidad de la vista. */
export interface SheetKeyView {
  /** Tonalidad original (valor elegido de la ficha), o `null`. */
  original: KeyValue | null
  /** Transporte que se aplica, o `null` si se ve la original. */
  transposition: Transposition | null
}

export const SheetKeyViewContext = createContext<SheetKeyView>({
  original: null,
  transposition: null
})

export function useSheetKeyView(): SheetKeyView {
  return useContext(SheetKeyViewContext)
}

/** Nombre de una nota del ámbito en una tonalidad (sin ella, la ortografía por defecto). */
export function rangeNote(midi: number, key: KeyValue | null): PitchSpelling {
  return (key && spellInKey(midi, key)) ?? defaultSpelling(midi)
}
