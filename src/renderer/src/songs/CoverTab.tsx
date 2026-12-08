import { useState } from 'react'
import { CoverForm } from './CoverForm'
import { CoverSearch } from './CoverSearch'
import { EMPTY_COVER_FIELDS, type CoverFields } from './songForm'

type CoverMode = 'search' | 'manual'

/**
 * Pestaña Cover de P2: por defecto, buscar la canción (H-020); "Introducir a
 * mano" pasa al formulario manual (H-022) y desde él se puede volver a buscar.
 * Lo escrito (título y artista) se conserva al cambiar. Al cambiar, el foco va
 * al título del nuevo formulario, porque el botón pulsado desaparece.
 */
export function CoverTab(): React.JSX.Element {
  const [mode, setMode] = useState<CoverMode>('search')
  const [fields, setFields] = useState<CoverFields>(EMPTY_COVER_FIELDS)
  // Solo se mueve el foco al cambiar de modo, no al abrir la pantalla (el
  // foco inicial es del `<h1>`, ADR 0015 D5).
  const [switched, setSwitched] = useState(false)

  function switchTo(next: CoverMode): void {
    setSwitched(true)
    setMode(next)
  }

  return mode === 'search' ? (
    <CoverSearch
      fields={fields}
      onFieldsChange={setFields}
      onManual={() => switchTo('manual')}
      focusOnMount={switched}
    />
  ) : (
    <CoverForm
      fields={fields}
      onFieldsChange={setFields}
      onSearch={() => switchTo('search')}
      focusOnMount={switched}
    />
  )
}
