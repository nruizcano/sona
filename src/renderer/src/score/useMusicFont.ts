import { useEffect, useState } from 'react'
import { loadMusicFont } from './musicFont'

/** Estado de la fuente musical. Sin ella no se puede medir ni dibujar. */
export function useMusicFont(): 'loading' | 'ready' | 'failed' {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    loadMusicFont().then(
      () => active && setState('ready'),
      () => active && setState('failed')
    )
    return () => {
      active = false
    }
  }, [])
  return state
}
