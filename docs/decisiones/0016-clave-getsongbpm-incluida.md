# 0016 — Clave de GetSongBPM incluida en la app
Estado: aceptada
Fecha: 2026-12-07

> Documento del agente `arquitecto`. Ticket SONA-34 (clientes de las fuentes de datos). Precisa la ADR 0001 D5 (GetSongBPM como fuente de tonalidad y tempo) y D6 (secretos cifrados con `safeStorage`).
> **Decisión tomada por la autora el 2026-12-07.** Esta ADR la deja por escrito con los detalles que necesitan `back` y quien cree el *workflow* de publicación.
> Comprobado en el repo el 2026-12-07: `electron-vite` 6.0.0 expone a `main` solo las variables con prefijo `MAIN_VITE_` o `VITE_`, al *preload* `PRELOAD_VITE_`/`VITE_` y al renderer `RENDERER_VITE_`/`VITE_` (`node_modules/electron-vite/dist/chunks/lib-*.js`, `envPrefix` de cada proceso). Vite toma esas variables de los `.env*` y también del entorno del proceso.

---

## Contexto

- GetSongBPM es gratuita, pero **para obtener una clave hace falta una web con un enlace visible a GetSongBPM.com**. La autora usa la URL del repo (sección Créditos del README, y «Acerca de», SONA-33).
- Una usuaria que solo instala la app no tiene esa web: **en la práctica no podría conseguir una clave**. Es distinto de la clave de Claude (H-070, SONA-29), que sí es de cada usuaria porque tiene coste (ADR 0006).
- Ya existe `src/main/secrets/store.ts`: almacén cifrado con `safeStorage` asíncrono, secretos `getSongBpmApiKey` y `anthropicApiKey`, y sin empaquetar lee `SONA_GETSONGBPM_API_KEY`/`SONA_ANTHROPIC_API_KEY`. `src/main/sources/getSongBpm.ts` pide la clave con `getApiKey()` y, si no hay, lanza `NO_API_KEY` sin llamar a la red.
- El repo es **público**: la clave no puede estar en ningún fichero versionado.
- Hoy solo existe `.github/workflows/ci.yml` (typecheck, lint, tests y `electron-vite build`). **No hay *workflow* de publicación**: el instalador se genera en local con `npm run build:win`.

## Opciones consideradas

| | **A. Clave incluida en el build** | B. Cada usuaria introduce la suya | C. Proxy propio en un servidor |
|---|---|---|---|
| Funciona al instalar | Sí, sin configurar nada | No: necesita una web con *backlink* | Sí |
| Coste y mantenimiento | Ninguno | Ninguno | Servidor, dominio, disponibilidad y seguridad |
| Exposición de la clave | Extraíble del instalador (`app.asar`) | Ninguna | Ninguna (queda en el servidor) |
| Encaje | App personal con clave gratuita | Inviable para una usuaria final | Fuera de alcance de una app personal |

**Elegida: A.**

## Decisión

### D1. Secreto en GitHub, nunca en el repo

- La clave se guarda como **secreto del repositorio en GitHub Actions** con el nombre `GETSONGBPM_API_KEY`.
- En local, la autora la tiene en `.env.local` (ya ignorado por `.gitignore`: `.env` y `.env.*`) o en una variable de entorno de su sesión de Windows.
- Ningún fichero versionado contiene la clave, ni de ejemplo. Un `.env.example`, si se crea, lleva el nombre de la variable con el valor vacío.

### D2. Inyección en tiempo de compilación, solo en `main`

- Variable de compilación: **`MAIN_VITE_GETSONGBPM_API_KEY`**. El prefijo `MAIN_VITE_` hace que `electron-vite` la sustituya **solo en el bundle de `main`**; el *preload* y el renderer no la ven.
- **Prohibido** usar el prefijo `VITE_` o `RENDERER_VITE_` para esta clave: llegaría al renderer.
- Se lee en **un único sitio**, `src/main/secrets/bundled.ts`:
  ```ts
  /** Clave de GetSongBPM incluida en el build (ADR 0016). `undefined` si no se inyectó. */
  export const BUNDLED_GETSONGBPM_API_KEY: string | undefined =
    import.meta.env.MAIN_VITE_GETSONGBPM_API_KEY?.trim() || undefined
  ```
  Se accede a la propiedad concreta, nunca a `import.meta.env` entero (Vite incrustaría todas las variables con prefijo).
- Tipo en `src/main/env.d.ts`: `interface ImportMetaEnv { readonly MAIN_VITE_GETSONGBPM_API_KEY?: string }`.
- **No se usa** `define` en `electron.vite.config.ts`: el prefijo ya limita la variable a `main` sin configuración extra.
- La clave de Claude **nunca** se incluye en el build (ADR 0006): no existe `MAIN_VITE_ANTHROPIC_API_KEY`.

### D3. Orden de prioridad

`getSecret('getSongBpmApiKey')` devuelve la primera que exista:

1. **Guardada** en el almacén cifrado (`stored`), si algún día hay campo opcional en Ajustes (D6).
2. **Variable de entorno de desarrollo** `SONA_GETSONGBPM_API_KEY` (`environment`), solo con `!app.isPackaged`, como hoy.
3. **Incluida en el build** (`bundled`).

Cambios en `createSecretStore`:
- Nueva dependencia opcional `bundled?: { getSongBpmApiKey?: string }` (el tipo no admite `anthropicApiKey`). `index.ts` le pasa `BUNDLED_GETSONGBPM_API_KEY`.
- `SecretSource` pasa a `'stored' | 'environment' | 'bundled'`. `hasSecret` y `getSecretSource` la tienen en cuenta.
- `deleteSecret` solo borra la guardada; si hay clave incluida, se vuelve a usar esa.

### D4. Sin clave incluida

- En forks, en el CI de las PR (GitHub no pasa secretos a los *workflows* de forks) y en builds locales sin la variable, `BUNDLED_GETSONGBPM_API_KEY` es `undefined`. GetSongBPM queda desactivada con `NO_API_KEY` y **el resto de fuentes funciona** (MusicBrainz, LRCLIB, Wikipedia).
- **Los tests nunca la necesitan**: inyectan `getApiKey` o el almacén con dobles. `ci.yml` no recibe el secreto.

### D5. La clave no sale de `main`

- **Nunca** se escribe en logs, mensajes de error, caché ni procedencia (ya lo cumple `getSongBpm.ts`: cabecera `X-API-KEY`, fuera de la clave de caché y de la procedencia). Tampoco se expone por IPC: a lo sumo, Ajustes podría recibir el **origen** (`bundled`), nunca el valor.
- **Comprobación automática**: `scripts/check-bundled-secret.mjs` (`npm run check:secret`), tras `electron-vite build`. Si `MAIN_VITE_GETSONGBPM_API_KEY` tiene valor, busca ese texto en todos los ficheros de `out/renderer` y `out/preload` y **falla** si aparece. Sin variable, no hace nada y termina bien. Nunca imprime la clave (solo la ruta del fichero donde aparece).
- `build:win` pasa a ejecutarlo: `npm run build && npm run check:secret && electron-builder --win`.

### D6. Publicación

- **Hoy no hay *workflow* de publicación.** La autora genera el instalador en local con la variable definida (`.env.local` o entorno) y `npm run build:win`.
- Cuando se cree (p. ej. `.github/workflows/release.yml`), el paso de build define la variable **solo en ese paso**:
  ```yaml
  - name: Build e instalador
    env:
      MAIN_VITE_GETSONGBPM_API_KEY: ${{ secrets.GETSONGBPM_API_KEY }}
    run: npm run build:win
  ```
  Solo se dispara por *tag* o a mano (`workflow_dispatch`) en el repo de la autora, nunca en `pull_request`. GitHub oculta el valor en los logs.

> **Implementado (2026-12-24, SONA-13):** `.github/workflows/release.yml`, solo al subir una etiqueta `vX.Y.Z` de `main` (`develop` es el trabajo en curso y `main`, lo publicado). Deja el instalador en una Release en **borrador**, que solo ven quienes pueden escribir en el repositorio (decisión de la autora), y falla si falta el secreto. El instalador no se sube con `actions/upload-artifact`: en un repositorio público lo podría descargar cualquiera con cuenta de GitHub. Antes de hacer pública una versión hay que decidir la licencia, revisar los avisos legales de las librerías y volver a aceptar el riesgo de D7.

### D7. Riesgo asumido

- **Cualquier clave incluida en una app Electron es extraíble** del instalador (`app.asar` se puede abrir; los *fuses* y la integridad del `asar` de la ADR 0010 impiden modificarlo, no leerlo). Si alguien abusa de ella, GetSongBPM puede suspender la cuenta.
- Mitigaciones:
  - Caché de 30 días en SQLite (ADR 0006 D6): cada canción se pide una vez al mes como mucho.
  - Límite de peticiones del cliente (1 cada 0,5 s, `GETSONGBPM_MIN_INTERVAL_MS`).
  - **Rotación**: nueva clave en GetSongBPM → actualizar el secreto `GETSONGBPM_API_KEY` y `.env.local` → nuevo build. Las versiones viejas pierden GetSongBPM (`INVALID_API_KEY`) y siguen funcionando con el resto de fuentes.
  - Opción futura de clave propia en Ajustes, con prioridad (D3).
- La clave es gratuita y solo da acceso a datos públicos: **riesgo bajo**, aceptado por la autora.

## Consecuencias

- GetSongBPM funciona al instalar, sin configurar nada.
- El campo de la clave de GetSongBPM en Ajustes **no forma parte de SONA-29** (que solo cubre la clave de Claude). Queda como opción futura; si se hace, usa `setSecret('getSongBpmApiKey', …)` y gana a la incluida.
- Los builds sin la variable (forks, CI) no tienen GetSongBPM; es el comportamiento esperado, no un fallo.
- Rotar la clave obliga a publicar una versión nueva.
- Implementación pendiente (`back`, en SONA-34): `bundled.ts`, `env.d.ts`, prioridad y origen `bundled` en el almacén con sus tests, `scripts/check-bundled-secret.mjs` y el cambio de `build:win`. El paso del *workflow* de publicación (D6) se añade cuando se cree ese *workflow*.
