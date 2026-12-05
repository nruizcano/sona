import { useEffect, useState } from 'react'
import { GENERIC_ERROR_TEXT, getErrorMessage } from './lib/errorMessages'
import { isMidiSupported } from './midi/access'

type VersionState =
  { status: 'loading' } | { status: 'ready'; version: string } | { status: 'error'; text: string }

/**
 * Pantalla mínima del andamiaje: comprueba el puente `window.sona` y si
 * Web MIDI está disponible. Las pantallas reales son de `front`.
 */
export function App(): React.JSX.Element {
  const [version, setVersion] = useState<VersionState>({ status: 'loading' })
  const midiAvailable = isMidiSupported()

  useEffect(() => {
    let cancelled = false
    window.sona.app.getVersion().then(
      (result) => {
        if (cancelled) return
        setVersion(
          result.ok
            ? { status: 'ready', version: result.value }
            : { status: 'error', text: getErrorMessage(result.error).text }
        )
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5): si la
        // promesa se rechaza es un fallo del puente.
        console.error('[ipc] app:getVersion rechazada', error)
        if (!cancelled) setVersion({ status: 'error', text: GENERIC_ERROR_TEXT })
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="app">
      <h1>Sona</h1>
      <dl>
        <dt>Versión</dt>
        <dd>
          {version.status === 'ready'
            ? version.version
            : version.status === 'error'
              ? version.text
              : '…'}
        </dd>
        <dt>Web MIDI</dt>
        <dd>{midiAvailable ? 'disponible' : 'no disponible'}</dd>
      </dl>
    </main>
  )
}
