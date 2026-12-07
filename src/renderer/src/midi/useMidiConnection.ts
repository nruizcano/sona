import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import type { MidiConnectionState, MidiConnectionStore } from './connection'
import type { MidiMessage } from './messages'

/**
 * Almacén de la conexión MIDI de la app. Lo crea `main.tsx` una sola vez
 * (`<MidiConnectionContext value={store}>`); los tests crean uno propio con un
 * acceso MIDI falso.
 */
export const MidiConnectionContext = createContext<MidiConnectionStore | null>(null)

/** El almacén de la conexión MIDI (para elegir la entrada o escuchar mensajes). */
export function useMidiConnectionStore(): MidiConnectionStore {
  const store = useContext(MidiConnectionContext)
  if (!store) throw new Error('useMidiConnection necesita <MidiConnectionContext>')
  return store
}

/** Estado de la conexión del piano MIDI; se actualiza al conectar o desconectar. */
export function useMidiConnection(): MidiConnectionState {
  const store = useMidiConnectionStore()
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

/**
 * Escucha los mensajes de la entrada que usa Sona mientras el componente está
 * montado. `listener` puede cambiar en cada render sin volver a suscribirse.
 */
export function useMidiMessages(listener: (message: MidiMessage) => void): void {
  const store = useMidiConnectionStore()
  const latest = useRef(listener)
  useEffect(() => {
    latest.current = listener
  })
  useEffect(() => store.messages.subscribe((message) => latest.current(message)), [store])
}
