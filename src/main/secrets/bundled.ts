/**
 * Clave de GetSongBPM incluida en el build (ADR 0016 D2).
 *
 * `electron-vite` sustituye `import.meta.env.MAIN_VITE_GETSONGBPM_API_KEY` al
 * compilar, y solo en el bundle de `main` (prefijo `MAIN_VITE_`): el preload y el
 * renderer no la ven. Sale de `.env.local` o del entorno al ejecutar
 * `npm run build` (en publicación, del secreto `GETSONGBPM_API_KEY` de GitHub).
 *
 * - Es el **único** sitio que la lee, y accede a la propiedad concreta: nunca a
 *   `import.meta.env` entero (Vite incrustaría todas las variables con prefijo).
 * - Nunca se usa el prefijo `VITE_` ni `RENDERER_VITE_` para esta clave.
 * - La clave de Claude nunca se incluye en el build (ADR 0006).
 * - `scripts/check-bundled-secret.mjs` (`npm run check:secret`) comprueba que
 *   el valor no aparece en `out/renderer` ni en `out/preload`.
 */

/** Clave de GetSongBPM incluida en el build (ADR 0016). `undefined` si no se inyectó. */
export const BUNDLED_GETSONGBPM_API_KEY: string | undefined =
  import.meta.env.MAIN_VITE_GETSONGBPM_API_KEY?.trim() || undefined
