<p align="center">
  <img src="assets/logo/sona-logo.svg" width="128" height="128" alt="Logo de Sona: una pianista con cascos dibujada con un trazo blanco luminoso sobre un fondo de colores del rosa al azul">
</p>

<h1 align="center">Sona</h1>

<p align="center"><strong>Tu mano derecha al piano: arregla, toca, aprende</strong></p>

Sona es una app de escritorio que te ayuda a arreglar covers a piano y aprender canciones: reúne la ficha de cada canción, convierte en partitura lo que tocas en tu piano y te deja preguntar al asistente cuando lo necesites.

> *Your right hand at the piano: arrange, play, learn.* Sona is a desktop app that helps you arrange piano covers and learn songs: it puts together a profile of each song, turns what you play on your piano into a score and lets you ask the assistant whenever you need to.

Visión en `docs/vision.md`; stack en `docs/decisiones/0001-propuesta-stack.md`; identidad (logo, eslogan y descripción) en `docs/producto/identidad.md`.

## Créditos

Sona consulta estos servicios para completar la ficha de cada canción (también se citan en Ajustes › Acerca de):

- [GetSongBPM.com](https://getsongbpm.com): tonalidad y tempo.
- [MusicBrainz](https://musicbrainz.org): identificación de las canciones (título, artista, álbum y año).
- [LRCLIB](https://lrclib.net): letras, solo para uso personal; sus derechos pertenecen a sus autores.
- [Wikipedia](https://www.wikipedia.org): contexto e historia de las canciones, con la licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Desarrollo

Siempre desde **Windows** (PowerShell o Windows Terminal), nunca desde WSL. Node 24 LTS (>= 24.15, `.nvmrc`; ADR 0009).

| Comando | Qué hace |
|---|---|
| `npm install` | Instala dependencias y descarga Electron (`postinstall`). |
| `npm run dev` | Arranca la app con recarga en caliente. |
| `npm run typecheck` | Comprueba tipos de main/preload/shared y de renderer/shared. |
| `npm run lint` | ESLint (typescript-eslint + React hooks). |
| `npm run format` | Formatea con Prettier (`format:check` solo comprueba). |
| `npm run test` | Tests con Vitest (`test:watch` en modo vigilancia). |
| `npm run check:native` | Comprueba que `better-sqlite3` carga con el Node de Electron (ADR 0009). |
| `npm run build` | Typecheck + compilación a `out/`. |
| `npm run preview` | Ejecuta la build de `out/` (carga desde `app://sona/`, ADR 0010). |
| `npm run build:win` | Instalador NSIS en `release/<versión>/`. |

### Claves de API en desarrollo

Las claves de API (GetSongBPM y Claude) se guardan cifradas con `safeStorage` (DPAPI) en la tabla `settings` de la BD, nunca en claro (`src/main/secrets/`, ADR 0001 D6). Solo en desarrollo (app sin empaquetar), si no hay clave guardada, se leen de variables de entorno. Se fijan en la misma sesión de PowerShell antes de arrancar:

```powershell
$env:SONA_GETSONGBPM_API_KEY = '...'
$env:SONA_ANTHROPIC_API_KEY = '...'
npm run dev
```

La app empaquetada nunca lee estas variables. Si hay una clave guardada en la app, tiene prioridad sobre la variable de entorno.

#### Clave de GetSongBPM incluida en el build

El instalador lleva incluida la clave de GetSongBPM (ADR 0016), para que funcione sin configurar nada. Se inyecta al compilar con la variable `MAIN_VITE_GETSONGBPM_API_KEY`, que `electron-vite` sustituye **solo en el bundle de `main`** (`src/main/secrets/bundled.ts`). Para generar el instalador en local, ponla en `.env.local` (ignorado por Git; puedes partir de la plantilla `.env.example`, que siempre va sin valores) o en la sesión de PowerShell:

```powershell
Copy-Item .env.example .env.local   # y rellena MAIN_VITE_GETSONGBPM_API_KEY en .env.local
# o bien: $env:MAIN_VITE_GETSONGBPM_API_KEY = '...'
npm run build:win
```

- `build:win` ejecuta `npm run check:secret` tras compilar: falla si el valor aparece en `out/renderer` o `out/preload` (nunca imprime la clave). Sin la variable no comprueba nada.
- Sin la variable (forks, CI) el build funciona igual, pero sin GetSongBPM; el resto de fuentes sí.
- Orden de prioridad de la clave: guardada en la app > `SONA_GETSONGBPM_API_KEY` (solo en desarrollo) > incluida en el build.
- Usa siempre el prefijo `MAIN_VITE_`: nunca `VITE_` ni `RENDERER_VITE_`, que la llevarían al renderer. La clave de Claude nunca se incluye en el build.
- No escribas claves en ningún fichero versionado.

## Estructura

- `src/main/` — proceso principal (back).
- `src/preload/` — puente `window.sona.*` (back).
- `src/renderer/` — React (front).
- `src/shared/` — contrato IPC (`ipc/`, ADR 0008), dominio (`domain/`), teoría (`music/`) y formatos (`formats/`). Código puro: sin Node, Electron ni DOM (sí librerías puras como `zod`).
- `resources/` — recursos empaquetados (iconos y, más adelante, muestras de piano).
