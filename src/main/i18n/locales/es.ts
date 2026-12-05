/**
 * Textos que muestra `main` en español (ADR 0012 D5 y D6): títulos y botones de
 * diálogos nativos, nombres de filtros de ficheros, `showMessageBox`,
 * notificaciones y etiquetas de menús. Es el catálogo de referencia
 * (`SOURCE_LOCALE`): se escribe primero y `en-GB` se compara con él.
 *
 * Hoy está vacío: `main` aún no muestra textos propios (sin menú empaquetada,
 * sin diálogos). Los diálogos de abrir y guardar (ADR 0005) nacen aquí, con
 * un *namespace* por área (`dialogs`, `menu`…), claves en inglés y en
 * `camelCase`, y el mismo texto en `en-GB.ts`.
 *
 * Los textos de la interfaz **no** van aquí: viven en el renderer.
 */
export const es = {
  main: {}
} as const
