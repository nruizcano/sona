# sona

App de escritorio (Electron) para arreglar covers a piano. Visión en `docs/vision.md`; stack en `docs/decisiones/0001-propuesta-stack.md`.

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

## Estructura

- `src/main/` — proceso principal (back).
- `src/preload/` — puente `window.sona.*` (back).
- `src/renderer/` — React (front).
- `src/shared/` — contrato IPC (`ipc/`, ADR 0008), dominio (`domain/`), teoría (`music/`) y formatos (`formats/`). Código puro: sin Node, Electron ni DOM (sí librerías puras como `zod`).
- `resources/` — recursos empaquetados (iconos y, más adelante, muestras de piano).
