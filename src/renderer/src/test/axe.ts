import axe from 'axe-core'
import { expect } from 'vitest'

/**
 * Comprueba con axe-core que un trozo del DOM no tiene infracciones de
 * accesibilidad (ADR 0014 D9). Se usa en el test de cada componente de `ui/` y
 * de cada pantalla, en sus estados principales.
 *
 * - `color-contrast` se desactiva: jsdom no calcula estilos, así que axe no
 *   puede medirlo. El contraste lo comprueba `styles/contrast.test.ts`.
 * - `region` se desactiva al probar componentes sueltos (no están dentro de un
 *   `main`); las pantallas pueden activarla con `{ region: true }`.
 */
export async function expectNoAxeViolations(
  container: Element = document.body,
  { region = false }: { region?: boolean } = {}
): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: region }
    }
  })
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help}\n` +
      violation.nodes.map((node) => `  ${node.html}`).join('\n')
  )
  expect(summary, summary.join('\n\n')).toEqual([])
}
