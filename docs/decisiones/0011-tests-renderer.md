# 0011 — Tests del renderer: Vitest con proyectos, jsdom y Testing Library
Estado: aceptada
Fecha: 2026-12-04 (propuesta), 2026-12-05 (aceptación)

> Documento del agente `arquitecto`. Completa la ADR 0001 (D2: "Vitest para tests y React Testing Library") con la configuración concreta. Responde a la pregunta que deja abierta el agente `front` ("el framework de tests").
> **Probado de verdad el 2026-12-04** en una carpeta temporal fuera del repo, con las mismas versiones del proyecto (Vitest 5.1.2, Vite 8.4.1, React 19.3.1, `@vitejs/plugin-react` 6.3.1): un test de componente con `window.sona` simulado, `findByText`, `user-event` y `jest-dom`, en un proyecto `node` y otro de renderer, con jsdom y con happy-dom. Se ejecutó con Node 22.13.1 (el de la autora) y con Node 24.23 (el de Electron 45).

---

## Contexto

- Hoy Vitest solo tiene entorno `node` (11 tests de contrato IPC, política de seguridad y validación). No hay forma de testear componentes de React.
- `vitest.config.mts` es independiente de `electron.vite.config.ts` (Vitest no lee la configuración de electron-vite) y repite los alias `@shared` y `@renderer`.
- Lo más delicado del renderer depende de APIs del navegador que un DOM simulado no tiene: Web MIDI, Web Audio (Tone.js, AudioWorklet), Canvas y medidas de SVG (VexFlow, cascada en Canvas 2D de la ADR 0003).

**Explicación para la autora:** jsdom y happy-dom son implementaciones del DOM escritas en JavaScript que corren dentro de Node. Permiten montar componentes de React y simular clics sin abrir un navegador, muy rápido. A cambio, no dibujan nada ni tienen audio ni MIDI.

---

## Pruebas realizadas (2026-12-04)

| Prueba | jsdom 31.0.1 | happy-dom 21.0.4 |
|---|---|---|
| Test de componente (React 19.3.1 + Testing Library 16.3.3 + `user-event` 14.6.14 + `jest-dom` 8.0.0) con **Node 24.23** | Pasa | Pasa |
| El mismo test con **Node 22.13.1** | **No arranca** (`undici` falla al cargar; jsdom 31 exige Node `^22.22.2 \|\| ^24.15.0`) | Pasa |
| `AudioContext` | No existe | No existe |
| `navigator.requestMIDIAccess` | No existe | No existe |
| `canvas.getContext('2d')` | `null` (y avisa de que hace falta `@napi-rs/canvas`) | `null` |
| `getBBox()` en SVG | No existe | Existe (sin medidas reales) |
| `matchMedia`, `ResizeObserver` | No existen | Existen |
| `structuredClone` | Existe | Existe |
| Proyectos de Vitest 5 (`test.projects`) con entornos distintos en una sola configuración | Funciona | Funciona |

---

## Opciones consideradas

| | **A. jsdom + Testing Library** | B. happy-dom + Testing Library | C. Vitest *Browser Mode* (Playwright + Chromium) | D. Tests dentro de Electron (Playwright `_electron`) |
|---|---|---|---|---|
| Qué es | DOM simulado en Node, el más fiel al estándar | DOM simulado en Node, más rápido y con más APIs "de relleno" | Los tests se ejecutan en un Chromium real | La app entera arrancada y controlada desde fuera (*end-to-end*) |
| Velocidad | Rápida | Algo más rápida | Más lenta (arranca un navegador) | Lenta |
| Canvas, SVG, Web Audio | No | No (algunas APIs existen pero sin comportamiento real) | **Sí** (Chromium real; MIDI sin dispositivos) | Sí |
| Requisitos | Node ≥ 22.22.2 o ≥ 24.15 | Node ≥ 20 | Navegador de Playwright descargado | App compilada |
| Popularidad/empleabilidad | **165 M descargas/semana**; el entorno por defecto en la documentación de Testing Library y en la mayoría de proyectos React | 38 M/semana | `@vitest/browser-playwright`: 18 M/semana, creciendo | Playwright es muy demandado, pero para E2E |
| Uso en Sona | **Componentes, *hooks*, stores y lógica de pantalla** | — | **Dibujo de partitura** (VexFlow) y Canvas, si hiciera falta | Más adelante, flujos completos |

**Elegida: A** para los tests de componentes. Encaja igual de bien que happy-dom para lo que se va a testear con un DOM simulado y es la opción más usada (criterio de la autora). happy-dom solo ganaría por velocidad y por tener `matchMedia`/`ResizeObserver`, que se simulan en una línea. **C** se decidirá en el *spike* S1 de VexFlow (ADR 0003), solo si hace falta testear el dibujo; no se instala ahora. **D** queda para más adelante.

---

## Decisión

### D1. Dependencias (`devDependencies`, las instala `front`)

`jsdom@^31.0.1`, `@testing-library/react@^16.3.3`, `@testing-library/dom@^10.4.2`, `@testing-library/user-event@^14.6.14`, `@testing-library/jest-dom@^8.0.0`.

Requisito: **Node ≥ 24.15** (recomendado, ADR 0009 D4) o ≥ 22.22.2.

### D2. Configuración: un `vitest.config.mts` con dos proyectos

`vitest.config.mts` es un fichero de configuración compartido (lo toca quien haga el cambio, con aviso al otro agente):

```ts
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const alias = {
  '@shared': resolve(import.meta.dirname, 'src/shared'),
  '@renderer': resolve(import.meta.dirname, 'src/renderer/src')
}

export default defineConfig({
  resolve: { alias },
  test: {
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'node', // main, preload y shared
          environment: 'node',
          include: ['src/{main,preload,shared}/**/*.test.ts']
        }
      },
      {
        extends: true,
        plugins: [react()],
        test: {
          name: 'renderer',
          environment: 'jsdom',
          include: ['src/renderer/**/*.test.{ts,tsx}'],
          setupFiles: ['src/renderer/src/test/setup.ts']
        }
      }
    ]
  }
})
```

- `npm run test` ejecuta los dos proyectos. Para uno solo: `npx vitest run --project renderer`.
- `src/shared` se testea en `node` a propósito: es código puro y así se comprueba que no depende del DOM.
- No se reutiliza `electron.vite.config.ts`: Vitest no lo lee. Los alias se mantienen duplicados (ya lo están) y un comentario en cada fichero lo recuerda.

### D3. Ficheros de apoyo del renderer (`front`)

- `src/renderer/src/test/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
```

  Al estar en `src/renderer/src/`, lo incluye `tsconfig.web.json` y los *matchers* de `jest-dom` quedan tipados en los tests.
- `src/renderer/src/test/sonaMock.ts`: `createSonaMock(overrides?)` devuelve un `SonaApi` (ADR 0008) en el que **cada método, por defecto, rechaza** con "sin mock para `<canal>`" (obliga a declarar en cada test lo que se usa) y ayudas `ok(value)` y `err(code, details?)` para construir sobres. Se instala con `vi.stubGlobal('sona', createSonaMock({ … }))`.
- *Polyfills* mínimos solo cuando un componente los necesite (`matchMedia`, `ResizeObserver`), en `setup.ts`.

### D4. Qué no se testea en jsdom y cómo se aísla

Regla general: **las APIs del navegador sin equivalente en jsdom se usan detrás de una interfaz propia y pequeña**. La lógica que hay alrededor es pura y se testea sin ellas; los componentes reciben una implementación falsa.

| API | Dónde vive | Cómo se testea |
|---|---|---|
| **Web MIDI** | `src/renderer/src/midi/` (`access.ts` de la ADR 0010 y una interfaz `MidiInputSource` que entrega mensajes con su `timeStamp`) | `FakeMidiInput` que emite mensajes con marcas de tiempo elegidas (tomas reproducibles). `access.ts` se testea con un `navigator.requestMIDIAccess` falso (`Object.defineProperty`). La cuantización (`src/shared/music/`) es pura y se testea en `node`. |
| **Web Audio / Tone.js** (metrónomo, reproducción, `Sampler`) | `src/renderer/src/audio/engine.ts` (interfaz `AudioEngine`: `start`, `stop`, `scheduleNotes`, `clock()`…) | Los componentes se testean con `vi.mock('@renderer/audio/engine')`. **No se importa `tone` en tests de jsdom.** La programación de eventos se apoya en `ScoreTimeline` (ADR 0003), que es pura y se testea en `node`. La sincronización de relojes (ADR 0004) se valida en el *spike* con el piano. |
| **AudioWorklet y `getUserMedia`** (F2, ADR 0007) | Detrás de la misma interfaz de audio | Igual que Web Audio; el procesador del *worklet* se escribe como función pura (bloque → pico/RMS) testeable en `node`. |
| **VexFlow (SVG) y medidas de texto** | La maquetación (`LayoutResult`, ADR 0003) separada del dibujo | La maquetación y el *hit testing* son puros: tests en `node` con la geometría. El componente "isla" de la partitura se sustituye por un doble en los tests de pantallas. El dibujo real: revisión visual en el *spike* S1 y, si compensa, Vitest *Browser Mode* (opción C) en un proyecto aparte. |
| **Canvas 2D** (cascada, ADR 0003) | Cálculo de posiciones puro + función de dibujo | Se testea el cálculo; el dibujo, a ojo o en *Browser Mode*. |
| **IPC** | `window.sona` | Siempre con `createSonaMock()`; nunca IPC real. |
| `requestAnimationFrame` y temporizadores | — | `vi.useFakeTimers()`; si el bucle de animación lo necesita, se inyecta el planificador. |

### D5. Qué se espera de los tests del renderer

- Componentes y pantallas: con Testing Library, por **rol y texto** (`getByRole`, `findByText`), no por clases CSS. `data-testid` solo si no hay otra forma.
- Stores de Zustand y `documentStore` (ADR 0002): sin React, como funciones (en el proyecto `renderer` si tocan el DOM; si no, mejor en `src/shared`).
- Lo que no puede fallar en silencio: errores del sobre IPC traducidos (ADR 0008 D7), estados vacíos y de error de cada pantalla (`docs/producto/pantallas.md`).

---

## Consecuencias

**Positivas**
- Tests de componentes rápidos con las herramientas más usadas en el mercado (Vitest + jsdom + Testing Library).
- Una sola orden (`npm run test`) para main, preload, shared y renderer, también en CI.
- Las partes difíciles (MIDI, audio, dibujo) quedan detrás de interfaces pequeñas, lo que además mejora el diseño.

**Negativas / costes**
- Lo que depende de Chromium (dibujo, audio, MIDI real) no tiene tests automáticos hasta que se decida *Browser Mode* o E2E; se cubre con los *spikes* y la revisión manual.
- jsdom 31 obliga a subir Node (ADR 0009 D4).

---

## Respuestas de la autora (2026-12-05)

La autora aceptó todas las recomendaciones.


1. ¿Aceptas **jsdom** (más usado) en lugar de happy-dom (algo más rápido)? Respuesta: **jsdom**.
2. ¿Dejamos la decisión sobre tests en Chromium real (*Browser Mode*) para el *spike* S1 de VexFlow? Respuesta: **sí**.
   > **Decisión tras S1 (2026-12-25, SONA-12; aceptada por la autora):** de momento, **sin *Browser Mode***. Los errores vistos en S1 (un puntillo tapado, un silencio en otra línea, la tinta negra en el tema oscuro) se detectan mirando la partitura, no con aserciones; las capturas automáticas añadirían Playwright y otro Chromium a la CI. Las reglas (alteraciones, barras, ligaduras, clic) son puras y ya tienen tests. El dibujo se revisa en la página `#/ui-catalog/score`. Se replantea si aparecen regresiones de dibujo.

---

## Fuentes (consultadas el 2026-12-04)

- Vitest, proyectos (`test.projects`, `extends` activo por defecto desde Vitest 5): https://vitest.dev/guide/projects
- Testing Library para React: https://testing-library.com/docs/react-testing-library/intro
- `jest-dom` con Vitest (`@testing-library/jest-dom/vitest`): https://github.com/testing-library/jest-dom
- jsdom (requisito de Node en `engines`): `npm view jsdom@31.0.1 engines`
- Versiones y descargas: `npm view` y `api.npmjs.org` (jsdom, happy-dom, @testing-library/react, @testing-library/jest-dom, @vitest/browser-playwright, vitest).
