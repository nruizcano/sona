/**
 * Texto de un botón o enlace que se repite en una lista: se ve corto y se oye
 * completo, diciendo a qué se refiere. `spoken` empieza por lo visible (WCAG 2.5.3).
 */
export function AccessibleLabel({
  visible,
  spoken
}: {
  visible: string
  spoken: string
}): React.JSX.Element {
  return (
    <>
      <span aria-hidden="true">{visible}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
