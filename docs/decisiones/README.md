# Registro de decisiones (ADR)

Cada decisión importante se guarda como `NNNN-titulo-corto.md` con este formato:

```markdown
# NNNN — Título
Estado: propuesta | aceptada | sustituida por NNNN
Fecha: AAAA-MM-DD

## Contexto
## Opciones consideradas
## Decisión
## Consecuencias
```

| Nº | Decisión | Estado |
|----|----------|--------|
| [0001](0001-propuesta-stack.md) | Stack tecnológico: Electron + React/TS, VexFlow, Tone.js/Tonal, Claude API, SQLite/Drizzle, repo único en `B:\dev\sona` | aceptada |
| [0002](0002-modelo-dominio-persistencia.md) | Modelo de dominio y persistencia: canción ↔ arreglos, documento JSON "compás primero" con figuras y dos voces, tomas MIDI inmutables, borradores en el documento, procedencia por valor, deshacer con parches de Immer | aceptada |
| [0003](0003-editor-render-partitura.md) | Editor y render de partitura: maquetación propia sobre VexFlow con caché, dos voces, vista previa de borradores, cascada en Canvas 2D, spike S1 | aceptada |
| [0004](0004-grabacion-midi-ajustar-pulso.md) | Grabación MIDI y Ajustar pulso: relojes y latencia, toma en curso como borrador vivo, re-cuantizar siempre como borrador nuevo | aceptada |
| [0005](0005-importar-exportar-musicxml-midi.md) | Importar/exportar MusicXML (conversor propio con fast-xml-parser) y MIDI (@tonejs/midi); sin OSMD; pruebas de ida y vuelta | aceptada |
| [0006](0006-control-gasto-ia.md) | Control del gasto de IA: pasarela única, contabilidad local con `usage`, estimación previa, límite mensual en euros (tipo del BCE), saldo agotado como error tipado y coste por ficha | aceptada |
| [0007](0007-grabacion-audio-interpretacion.md) | Audio de la interpretación (F2): getUserMedia + AudioWorklet, WAV 24 bits en disco, MIDI sincronizado, MP3 con Mediabunny; spike del FP-30X | aceptada |
| [0008](0008-contrato-ipc.md) | Contrato IPC: esquemas con zod 4 en `src/shared/ipc/`, sobre `{ ok, value } \| { ok, error }`, errores con código (texto en el front), eventos, progreso y cancelación; preload sin zod | aceptada |
| [0009](0009-sqlite-electron-45.md) | SQLite en Electron 45: better-sqlite3 13 (Node-API, binario incluido) + Drizzle 0.45 sin recompilar; fuera `install-app-deps`; Node 24 LTS en desarrollo y CI; `node:sqlite` como sustituto futuro (precisa la ADR 0001 D7) | aceptada |
| [0010](0010-protocolo-app-y-web-midi-sysex.md) | Cargar la app desde `app://sona/` (no `file://`), *fuses* endurecidos; `midiSysex` concedido (inevitable) con SysEx prohibido en el front | aceptada |
| [0011](0011-tests-renderer.md) | Tests del renderer: proyectos de Vitest (`node` y `renderer`), jsdom + Testing Library, `window.sona` simulado; MIDI, audio y dibujo detrás de interfaces | aceptada |
| [0012](0012-internacionalizacion.md) | Internacionalización: `es` y `en-GB` con i18next 27 + react-i18next 18, catálogos en TypeScript con paridad comprobada en CI, idioma del sistema o elegido en Ajustes (sin reiniciar), canales `i18n:*`, formateo musical en `src/shared/music/format/`, IA en el idioma de la interfaz, instalador en inglés y español | aceptada |
| [0013](0013-copias-migraciones-fallos-bd.md) | Base de datos: copia con `VACUUM INTO` antes de migrar (3 copias en `userData/backups`), migrador propio con `foreign_keys` desactivadas fuera de la transacción y `foreign_key_check` (evita borrados en cascada al reconstruir tablas), test de conservación de datos, y diálogo nativo según la causa del fallo, sin modo degradado | aceptada |
| [0014](0014-estilos-ui.md) | Estilos de la interfaz: Tailwind CSS 4 con tokens propios (paleta de la autora, `light-dark()`), primitivas Base UI tras componentes propios, iconos Lucide, tema claro/oscuro según el sistema, alto contraste y `forced-colors`, ajustes de texto, fuente, controles y movimiento, límites de los efectos de luz de la cascada, colores resueltos para VexFlow y Canvas, y accesibilidad WCAG 2.2 AA verificada en CI (axe, contraste, lint); página de muestra sin Storybook. Actualizada el 2026-12-06 con la asignación de la paleta: escenario oscuro para la cascada y el teclado en los dos temas, tokens `hand-none`, `score-ink-muted`, `stage-bg` y `stage-text`, teclado en alto contraste medido por la marca en tinta y acento fuera del escenario | aceptada |
| [0015](0015-enrutado.md) | Enrutado: React Router 8 en modo datos con `createHashRouter` (sin *fallback* de SPA), mapa de rutas del MVP con Inicio en `/` (SONA-55; antes, `/library`) y `#/settings/:section`, página de muestra solo en desarrollo, la pantalla y los ids en la URL y el resto en Zustand, foco al `<h1>` y `document.title` por pantalla, `aria-current` con `NavLink`, tests con `createMemoryRouter` | aceptada |
| [0016](0016-clave-getsongbpm-incluida.md) | Clave de GetSongBPM incluida en la app: secreto de GitHub `GETSONGBPM_API_KEY` (nunca en el repo), inyectada al compilar solo en `main` (`MAIN_VITE_GETSONGBPM_API_KEY`), prioridad guardada > entorno de desarrollo > incluida, sin clave GetSongBPM se desactiva (`NO_API_KEY`), comprobación de que no llega a `out/renderer` ni `out/preload`, riesgo de extracción asumido (clave gratuita) | aceptada |
| [0017](0017-copias-periodicas-restaurar-desde-ajustes.md) | Copias periódicas (cada 7 días al arrancar, 3 en `backups/periodic/`, mismo nombre y `VACUUM INTO` validado) y restaurar desde Ajustes: marcador `sona.db.restore-pending` + `app.relaunch()`/`app.quit()`, sustitución en el siguiente arranque con copia previa de la BD actual en `backups/previous/`; canales `backups:list`, `backups:restore` (id opaco, nunca rutas) y `backups:openFolder`; sección `#/settings/backups`. Amplía la ADR 0013 | aceptada |

Notas de viabilidad (no son ADRs): [vídeo MP4, Descubrir, PDF e importar PDF](../arquitectura/viabilidad-fases-3-4.md).
