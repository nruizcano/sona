import { useTranslation } from 'react-i18next'
import { useMidiConnection } from './useMidiConnection'

export interface MidiStatus {
  /** Hay al menos una entrada MIDI conectada. */
  readonly connected: boolean
  /** Nombre de la entrada o motivo por el que no hay piano ("No conectado"…). */
  readonly text: string
  /** Último cambio de conexión, ya redactado para anunciarlo (o `''`). */
  readonly announcement: string
}

/**
 * Estado del piano MIDI en texto (SONA-23, CA3), para la barra lateral y para
 * Ajustes › Piano. Si hay varias entradas conectadas, se muestra la que usa
 * Sona (la elegida en Ajustes › Piano o, si no, la primera; SONA-32).
 */
export function useMidiStatus(): MidiStatus {
  const { t } = useTranslation('shell')
  const state = useMidiConnection()
  switch (state.status) {
    case 'ready': {
      const input = state.inputs.find(({ id }) => id === state.selectedId)
      const change = state.lastChange
      return {
        connected: input !== undefined,
        text: input ? input.name : t('midi.notConnected'),
        announcement: change
          ? change.kind === 'connected'
            ? t('midi.connected', { name: change.name })
            : t('midi.disconnected', { name: change.name })
          : ''
      }
    }
    case 'pending':
      return { connected: false, text: t('midi.pending'), announcement: '' }
    case 'unsupported':
      return { connected: false, text: t('midi.unsupported'), announcement: '' }
    case 'denied':
      return { connected: false, text: t('midi.denied'), announcement: '' }
    case 'error':
      return { connected: false, text: t('midi.error'), announcement: '' }
  }
}
