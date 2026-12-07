import { createContext, useContext, useSyncExternalStore } from 'react'
import type { MidiConnectionState, MidiConnectionStore } from './connection'

/**
 * Almacén de la conexión MIDI de la app. Lo crea `main.tsx` una sola vez
 * (`<MidiConnectionContext value={store}>`); los tests crean uno propio con un
 * acceso MIDI falso.
 */
export const MidiConnectionContext = createContext<MidiConnectionStore | null>(null)

/** Estado de la conexión del piano MIDI; se actualiza al conectar o desconectar. */
export function useMidiConnection(): MidiConnectionState {
  const store = useContext(MidiConnectionContext)
  if (!store) throw new Error('useMidiConnection necesita <MidiConnectionContext>')
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
