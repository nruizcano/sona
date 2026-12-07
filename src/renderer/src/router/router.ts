import { createHashRouter } from 'react-router'
import { routes } from './routes'

/**
 * Router de la app (ADR 0015 D1 y D2): por *hash* (`index.html#/library`),
 * porque el protocolo `app://` no tiene *fallback* de SPA (ADR 0010). Se crea
 * una sola vez, fuera del árbol de React. **Solo lo importa `main.tsx`**: toca
 * `window.location`, así que los tests usan `renderWithRouter` (memoria).
 */
export const router = createHashRouter(routes)
