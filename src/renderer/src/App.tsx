import { useEffect, useState } from 'react'

/**
 * Pantalla mínima del andamiaje: comprueba el puente `window.sona` y si
 * Web MIDI está disponible. Las pantallas reales son de `front`.
 */
export function App(): React.JSX.Element {
  const [version, setVersion] = useState<string | null>(null)
  const [versionError, setVersionError] = useState(false)
  const midiAvailable = 'requestMIDIAccess' in navigator

  useEffect(() => {
    let cancelled = false
    window.sona.app.getVersion().then(
      (value) => {
        if (!cancelled) setVersion(value)
      },
      () => {
        if (!cancelled) setVersionError(true)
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
        <dd data-testid="app-version">{versionError ? 'error' : (version ?? '…')}</dd>
        <dt>Web MIDI</dt>
        <dd data-testid="midi-status">{midiAvailable ? 'disponible' : 'no disponible'}</dd>
      </dl>
    </main>
  )
}
