/** Texto visible y su lectura para lectores de pantalla (forma larga, `terminologia.md` §1). */
export interface SpokenText {
  visible: string
  spoken: string
}

/**
 * Pinta `visible` y hace que el lector de pantalla lea `spoken` (p. ej.
 * "Mi♭ mayor" se lee "mi bemol mayor"; una raya se lee "Sin tonalidad").
 */
export function Spoken({ visible, spoken }: SpokenText): React.JSX.Element {
  if (visible === spoken) return <>{visible}</>
  return (
    <>
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
