# Sona

App de escritorio para Windows que asiste en el arreglo de covers a piano y el aprendizaje de canciones. Visión completa en `docs/vision.md`. Stack aceptado en `docs/decisiones/0001-propuesta-stack.md`.

## Ubicación y entorno
- Repo: `B:\dev\sona` (fuera de OneDrive) → github.com/nruizcano/sona.
- Se desarrolla y ejecuta **en Windows** (el piano MIDI está conectado allí). `npm install` y `npm run dev` **siempre desde Windows** (PowerShell/Windows Terminal), nunca desde WSL: better-sqlite3 es un módulo nativo.

## Stack
Electron + React 19 + TypeScript + Vite (electron-vite) + Zustand · VexFlow 5 sobre modelo de partitura propio · Web MIDI · Tone.js + Tonal · Claude API · SQLite (better-sqlite3) + Drizzle · electron-builder (NSIS).

## Estructura
- `src/main/` — **back**: proceso principal de Electron (IPC, BD, APIs externas, Claude, secretos, ficheros).
- `src/preload/` — **back**: puente seguro `window.sona.*`.
- `src/renderer/` — **front**: React (pantallas, partitura, MIDI, audio).
- `src/shared/` — modelo de dominio y contrato IPC compartidos.
- `docs/` — visión, producto, música y decisiones (ADRs). Es la memoria común de los agentes.
- `.claude/agents/` — agentes: `producto`, `arquitecto`, `musicologo`, `front`, `back`.

## Sobre la autora
- Desarrolladora web (JS/TS) y pianista que arregla covers. Usuaria principal de la app.
- Criterio tecnológico: preferir tecnologías **populares y demandadas en el mercado laboral** (le sirve de práctica profesional), siempre que encajen bien con el proyecto. Si la más popular encaja claramente peor, decirlo y explicar el coste.

## Forma de trabajo
- Idioma: español en documentación e informes; código e identificadores en inglés.
- Las decisiones importantes se registran como ADR en `docs/decisiones/`. Las aceptadas son obligatorias.
- Cada agente lee `docs/` antes de trabajar y deja sus resultados ahí.
- La interfaz cumple `docs/accesibilidad.md` (WCAG 2.2 AA como mínimo); su lista se revisa en cada PR que toque la interfaz.
- `front` y `back` no tocan el territorio del otro; los cambios en `src/shared/` (contrato IPC) se coordinan explícitamente.
- Hooks de Claude Code (`.claude/settings.json`, scripts en `.claude/hooks/`): tras editar un `.ts`/`.tsx` de `src/` se ejecutan el typecheck afectado y los tests relacionados (si fallan, hay que corregirlo); se bloquea `npm install`/`npm run dev` desde WSL; y se avisa si `front` o `back` entran en el territorio del otro o si se toca `src/shared/`.
