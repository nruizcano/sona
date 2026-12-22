# 0008 — Contrato IPC: esquemas con zod, sobre de resultado y errores tipados
Estado: aceptada
Fecha: 2026-12-04 (propuesta), 2026-12-05 (aceptación), 2026-12-10 (precisión: evento de hecho con el estado completo en D6, SONA-35), 2026-12-10 (corrección: el ejemplo de canal de D2 pasa de `songs:get`, que sale del contrato, a `songs:getSheet`, SONA-36), 2026-12-10 (precisión: uniones discriminadas de objetos estrictos en las entradas, D3, SONA-36), 2026-12-10 (precisión: discriminante anidado en `value` y normalizaciones que conservan el tipo, D3, SONA-37), 2026-12-22 (precisión: generaciones con IA como estado de la ficha en D6, SONA-38)

> Documento del agente `arquitecto`. Concreta el "contrato IPC tipado" de la ADR 0001 (D8) y la librería de esquemas que dejaron pendiente las ADRs 0002 (D5, `saveDocument`) y 0006 (D10, errores tipados y evento `ai.spendChanged`).
> Versiones y descargas consultadas el 2026-12-04 con `npm view` y `api.npmjs.org` (última semana). Comportamiento de zod 4.6.7 comprobado con un script en una carpeta temporal (fuera del repo) ejecutado con el Node 24.23 de Electron 45.6.1.

---

## Contexto

**Estado actual** (andamiaje en `develop`):
- `src/shared/ipc.ts` define los nombres de canal (`IPC_CHANNELS`), un mapa de tipos `IpcContract` y la interfaz `SonaApi` escrita a mano. Solo existe `app:getVersion`.
- `src/main/ipc/handle.ts` comprueba el remitente (`isAppUrl`) y llama a un validador escrito a mano (`expectNoArgs`).
- `src/preload/index.ts` expone `window.sona.app.getVersion()` con `contextBridge`.

**Lo que viene** y obliga a decidir ya:
- `arrangements.saveDocument({ id, document, baseRevision })` (ADR 0002, D5): un `ScoreDocument` de 300–600 KB que llega del renderer cada segundo y que `main` debe validar antes de escribirlo.
- La IA (ADR 0006) devuelve errores **esperables** con datos (`CONFIRMATION_REQUIRED` con la estimación, `CREDIT_EXHAUSTED`…) y emite el evento `ai.spendChanged`.
- Importar y exportar (ADR 0005), rellenar la ficha (M1) y otras operaciones largas necesitan **progreso** y, a veces, **cancelación**.
- La salida estructurada de Claude (ADR 0001, D6) necesita JSON Schema de los mismos tipos del dominio.

**Restricciones técnicas de Electron** (documentación oficial):
- Un error lanzado dentro de `ipcMain.handle` "se serializa y solo llega al renderer la propiedad `message`" (ver `ipcMain.handle`). Se pierden el tipo, el código y cualquier dato extra. Por eso los errores esperables no pueden viajar como excepciones.
- `contextBridge` copia los valores y **descarta los prototipos**: las instancias de clase (incluidas las subclases de `Error`) llegan como objetos planos o pierden sus propiedades.
- El preload se ejecuta con `sandbox: true`: solo puede hacer `require` de un conjunto reducido de módulos de Electron. electron-vite **externaliza por defecto las `dependencies`** también en el preload (documentación de electron-vite, "Dependency handling"), así que si el preload importara `zod` como valor, el `require('zod')` fallaría al arrancar.
- `src/shared` no puede importar Node, Electron ni React (regla de ESLint). **Sí puede importar librerías puras de JavaScript** como `zod`: no dependen de Node ni del DOM. Esta ADR lo permite de forma explícita.

---

## Opciones consideradas

### 1. Librería de esquemas

| | **zod 4** (4.6.7, MIT) | valibot 1 (1.6.0, MIT) | TypeBox (0.34.52) / ArkType (3.0.3) | Validadores a mano |
|---|---|---|---|---|
| Descargas/semana | **452 M** | 36 M | 171 M (casi todo como dependencia de Fastify y similares) / 3 M | — |
| Tipos TS derivados del esquema | Sí (`z.infer`) | Sí | Sí | No: tipos y validación por separado; se desincronizan |
| JSON Schema (para Claude, ADR 0001 D6) | **Nativo** (`z.toJSONSchema`, comprobado) | Con un paquete aparte | TypeBox lo es por diseño; ArkType, aparte | No |
| Integración con el resto del stack | **`@anthropic-ai/sdk` 1.17.0** trae `zodOutputFormat` y `betaZodTool` (comprobado en el paquete) y declara `zod` como dependencia *peer*; Drizzle tiene `drizzle-zod`; React Hook Form tiene *resolver* de zod (formularios de Ajustes) | Menor | Menor | — |
| Dependencias | Ninguna | Ninguna | Ninguna | — |
| Tamaño | Mayor que valibot, pero en Electron no importa (no se descarga por red) | El más pequeño (su principal ventaja, irrelevante aquí) | Medio | — |
| Rendimiento | Validar un `ScoreDocument` de 563 KB (3.200 eventos, 100 compases, dos voces por mano): **4,5 ms** (medido). Cabe de sobra en el guardado cada segundo. | Similar o mejor | ArkType y TypeBox compilado, más rápidos | El más rápido, pero hay que escribirlo y mantenerlo |
| Errores | `issues` con `path`, `code` y `message`; **no incluyen el valor recibido** (comprobado) | Similar | Similar | A medida |
| Popularidad/empleabilidad | **El estándar de facto** en TypeScript (formularios, APIs, tRPC, SDKs de IA) | Creciendo | Nicho | — |

**Encaje y popularidad apuntan a lo mismo: zod 4.** valibot solo gana en tamaño, que no importa en una app de escritorio.

### 2. Cómo viajan los errores

| | **A. Sobre de resultado `{ ok: true, value } \| { ok: false, error }`** | B. Lanzar en `main` y reconstruir el error en el preload a partir de `message` (por ejemplo, JSON dentro del mensaje) | C. tRPC sobre IPC (`electron-trpc` 1.0.0) |
|---|---|---|---|
| Errores tipados | Sí: el tipo del error forma parte del resultado y TypeScript obliga a tratarlo | Frágil: depende del formato de un texto que Electron no garantiza (añade "Error invoking remote method…") | Sí, con su propio formato |
| Errores esperables (saldo agotado, conflicto) | Son valores normales, no excepciones | Excepciones | Excepciones tipadas |
| Complejidad | Baja: un tipo y una función de despacho | Media | Alta: otra capa, un único canal genérico en el preload (menos explícito para revisar la seguridad), poca adopción (`electron-trpc`: 8,5 k descargas/semana) |

**Elegida: A.**

### 3. Mensajes de error para la interfaz

| | **A. `main` envía un código; `front` lo traduce a español** | B. `main` envía el texto en español listo para mostrar |
|---|---|---|
| Quién decide el texto | `front`/`producto`, junto al resto de textos de la interfaz | `back`, lejos de la pantalla |
| Botones y enlaces del mensaje ("Abrir consola", "Ir a Ajustes", ADR 0006) | Naturales: el front decide qué mostrar según el código | Hay que inventar un formato para acciones |
| Exhaustividad | `Record<IpcErrorCode, …>`: si `back` añade un código, el typecheck del renderer falla hasta que `front` lo traduce | Ninguna |

**Elegida: A.** El `message` del error es técnico (para el log y las DevTools) y **nunca se muestra** tal cual.

---

## Decisión

### D1. Dependencia y regla de `src/shared`

- `zod@^4.6.7` en `dependencies` (lo usa `main` en ejecución). El renderer lo empaqueta con Vite; en `main` queda externo y lo incluye electron-builder.
- Se importa siempre como `import * as z from 'zod'` (API de zod 4). No se usan `zod/v3` ni `zod/mini`.
- **`src/shared` puede importar `zod`** y las librerías puras que nombren las ADRs (por ejemplo, `tonal`, `fast-xml-parser`, `@tonejs/midi`, `fflate`). Siguen prohibidos `node:*`, `electron`, `react` y `react-dom`. `back` añade un comentario en la regla de ESLint de `src/shared` que lo diga.
- **El preload no importa `zod` ni los esquemas como valor** (solo `import type`). Se impone con ESLint en `src/preload/**`:

```js
// eslint.config.mjs, bloque nuevo para el preload
{
  files: ['src/preload/**/*.ts'],
  rules: {
    '@typescript-eslint/no-restricted-imports': ['error', {
      patterns: [{
        group: ['zod', 'zod/*', '@shared/ipc/contract', '@shared/domain', '@shared/domain/*'],
        allowTypeImports: true,
        message: 'El preload (sandbox) solo puede importar electron y @shared/ipc/channels. Usa import type para los tipos.'
      }]
    }]
  }
}
```

### D2. Estructura en `src/shared/ipc/` (sustituye a `src/shared/ipc.ts`)

| Fichero | Contenido | ¿Importa zod? | ¿Lo importa el preload? |
|---|---|---|---|
| `channels.ts` | `IPC_CHANNELS` (peticiones) e `IPC_EVENTS` (eventos de `main` → renderer), `IpcChannel`, `IpcEvent`, `ALL_IPC_CHANNELS`, `ALL_IPC_EVENTS`, `isIpcChannel` | No | Sí (valor) |
| `errors.ts` | `IPC_ERROR_CODES`, `IpcErrorCode`, `IpcErrorDetailsMap`, `IpcError<E>` | No | Solo tipos |
| `result.ts` | `IpcResult<T, E>` | No | Solo tipos |
| `contract.ts` | `ipcContract` (esquemas de entrada, salida y errores de cada canal) e `ipcEvents` (esquema de cada evento) | **Sí** | No |
| `api.ts` | Tipos derivados: `IpcInput<C>`, `IpcOutput<C>`, `IpcChannelResult<C>`, `IpcEventPayload<E>`, `SonaApi` (con `import type` de `contract.ts`) | Solo tipos | Solo tipos |

No hay `index.ts` (*barrel*) para que el preload no arrastre `contract.ts` sin querer.

**Convenciones** (se mantienen las del andamiaje):
- Canal de petición: `<dominio>:<acción>` (`songs:getSheet`, `arrangements:saveDocument`) → `window.sona.<dominio>.<acción>(input?)`.
- Evento: `<dominio>:<hecho>` en pasado o `…Progress` (`ai:spendChanged`, `songs:fillProgress`) → `window.sona.<dominio>.on<Hecho>(listener)`, que devuelve la función para darse de baja. Las ADRs 0002–0007 escriben `ai.spendChanged` o `ai.getSpend()`: son estos mismos canales con la notación de punto.
- **Cada canal recibe 0 o 1 argumento**, y si lo recibe es un **objeto** (`z.strictObject`). Así los campos tienen nombre, se pueden añadir campos opcionales sin romper llamadas y la validación es una sola.

**Ejemplo de `channels.ts`:**

```ts
export const IPC_CHANNELS = {
  app: { getVersion: 'app:getVersion' },
  arrangements: { saveDocument: 'arrangements:saveDocument' }
} as const

export const IPC_EVENTS = {
  ai: { spendChanged: 'ai:spendChanged' }
} as const
```

**Ejemplo de `errors.ts`:**

```ts
export const IPC_ERROR_CODES = [
  // Cualquier canal puede devolverlos (los añade dispatch, no se declaran):
  'INVALID_INPUT', // la entrada no cumple el esquema: es un bug del renderer
  'INTERNAL',      // excepción no prevista en main (queda en el log)
  // Comunes:
  'NOT_FOUND',
  'CONFLICT',      // p. ej. baseRevision distinta (ADR 0002 D5)
  'CANCELLED',     // operación cancelada (D6)
  // IA (ADR 0006 D1 y D10):
  'NO_API_KEY', 'INVALID_API_KEY', 'BUDGET_EXCEEDED', 'CONFIRMATION_REQUIRED',
  'CREDIT_EXHAUSTED', 'PROVIDER_LIMIT'
  // Los de red, fuentes externas y ficheros se añaden con el primer canal que los use.
] as const
export type IpcErrorCode = (typeof IPC_ERROR_CODES)[number]

/** Datos extra de los códigos que los necesitan. El resto no lleva `details`. */
export interface IpcErrorDetailsMap {
  INVALID_INPUT: { issues: { path: string; code: string }[] }
  CONFLICT: { currentRevision: number }
  CONFIRMATION_REQUIRED: { typicalUsd: number; worstCaseUsd: number }
  BUDGET_EXCEEDED: { monthUsd: number; limitEur: number; estimateUsd: number }
}

export type IpcError<E extends IpcErrorCode = IpcErrorCode> = {
  [K in E]: { code: K; message: string } & (K extends keyof IpcErrorDetailsMap
    ? { details: IpcErrorDetailsMap[K] }
    : { details?: never })
}[E]
```

**`result.ts`:**

```ts
export type IpcResult<T, E extends IpcErrorCode = IpcErrorCode> =
  | { ok: true; value: T }
  | { ok: false; error: IpcError<E> }
```

**Ejemplo de `contract.ts`:**

```ts
import * as z from 'zod'
import { ScoreDocumentSchema } from '@shared/domain/schema'
import type { IpcChannel, IpcEvent } from './channels'
import type { IpcErrorCode } from './errors'

interface ChannelSpec {
  readonly input: z.ZodType
  readonly output: z.ZodType
  readonly errors: readonly IpcErrorCode[] // errores de dominio que puede devolver
}

export const ipcContract = {
  'app:getVersion': { input: z.void(), output: z.string(), errors: [] },
  'arrangements:saveDocument': {
    input: z.strictObject({
      id: z.uuid(),
      document: ScoreDocumentSchema,
      baseRevision: z.int().nonnegative()
    }),
    output: z.object({ revision: z.int() }),
    errors: ['NOT_FOUND', 'CONFLICT']
  }
} as const satisfies Record<IpcChannel, ChannelSpec>

export const ipcEvents = {
  'ai:spendChanged': { payload: AiSpendSchema }
} as const satisfies Record<IpcEvent, { payload: z.ZodType }>
```

`satisfies Record<IpcChannel, ChannelSpec>` hace que el typecheck falle si falta un canal en el contrato o si sobra uno que no está en `channels.ts`.

**`api.ts` (solo tipos):**

```ts
import type * as z from 'zod'
import type { ipcContract, ipcEvents } from './contract'
import type { IpcChannel, IpcEvent } from './channels'
import type { IpcResult } from './result'

type Contract = typeof ipcContract
export type IpcInput<C extends IpcChannel> = z.infer<Contract[C]['input']>
export type IpcOutput<C extends IpcChannel> = z.infer<Contract[C]['output']>
export type IpcChannelErrors<C extends IpcChannel> =
  | Contract[C]['errors'][number]
  | 'INVALID_INPUT'
  | 'INTERNAL'
export type IpcChannelResult<C extends IpcChannel> = IpcResult<IpcOutput<C>, IpcChannelErrors<C>>
export type IpcEventPayload<E extends IpcEvent> = z.infer<(typeof ipcEvents)[E]['payload']>
export type Unsubscribe = () => void
// SonaApi se deriva con tipos mapeados: por cada dominio, una función por canal
// (sin parámetro si la entrada es z.void()) y un `on<Evento>` por evento.
export type SonaApi = /* … tipo mapeado … */
```

`back` escribe el tipo mapeado de `SonaApi` y un test de tipos (`expectTypeOf`) que fija la forma de `window.sona.app.getVersion` y de un evento.

### D3. Reglas para los esquemas

- **Fuente de verdad única:** todo lo que cruza el IPC o se guarda como JSON (el `ScoreDocument`, los valores de la ficha, los ajustes) se define como esquema de zod en `src/shared` y su tipo se obtiene con `z.infer`. No se escriben interfaces paralelas.
- Los esquemas del dominio viven junto al dominio (`src/shared/domain/schema.ts` y similares), no en `ipc/`. `contract.ts` los importa.
- Entradas: `z.strictObject` (rechaza claves desconocidas). Salidas: `z.object`.

  > **Precisión (2026-12-10, SONA-36): uniones discriminadas en la entrada.** Una entrada también puede ser `z.discriminatedUnion('<campo>', [...])` si **todas** sus opciones son `z.strictObject` con el discriminante como literal. Se usa **solo** cuando el tipo de otros campos depende de un discriminante (p. ej. `songs:editFieldValue`: la forma de `value` depende de `field`), porque así el tipo TS queda correlacionado, el renderer no compila combinaciones imposibles y `main` no tiene que volver a validar. No se usa `z.union` sin discriminante más `superRefine` para eso. Sigue valiendo "0 o 1 argumento y siempre un objeto" (D2): cada opción es un objeto estricto. El test de forma del contrato (`src/shared/ipc/contract.test.ts`) acepta `z.strictObject` o una unión discriminada de `z.strictObject`, y nada más.

  > **Precisión (2026-12-10, SONA-37): discriminante dentro de `value` y normalizaciones.** La misma regla vale anidada: el `value` de una opción puede ser a su vez una unión discriminada de `z.strictObject` cuando su forma depende de otro campo. Ejemplo: `LyricsInput` (`src/shared/domain/songSheet.ts`), discriminada por `instrumental`: `{ instrumental: false, text }` o `{ instrumental: true }`, en lugar de un `text` opcional que solo valga con `instrumental: false`. La regla de "sin transformaciones" (abajo) **no** prohíbe `.trim()` ni `.overwrite()` de zod 4: conservan el tipo (el de entrada y el de salida coinciden). Se usan solo para normalizar (recortar, saltos de línea CRLF → LF) y la normalización la aplica `main` al validar en `dispatch` (usa `parsed.data`): el renderer puede enviar el texto tal cual lo pegó la autora.

- **Sin transformaciones** (`.transform`, `.pipe`, `z.coerce`) en esquemas que crucen el IPC: así el tipo de entrada y el de salida coinciden y `z.infer` basta. Sí se permiten `.refine`/`.superRefine`.
- **Solo tipos que soporta el *structured clone* y `contextBridge`:** objetos planos, arrays, `string`, `number` finito, `boolean`, `null`, `Uint8Array`/`ArrayBuffer`. Sin `Date` (fechas en ISO 8601, como en la ADR 0002), sin `Map`/`Set`, sin clases y sin funciones. Para "no hay valor" en salidas se usa `null`.
- **`ScoreDocument`:** zod valida la **forma**; `validateDocument` (ADR 0002) valida los **invariantes musicales** (duraciones de cada voz, ligaduras…). El handler de `saveDocument` ejecuta los dos, en ese orden. Si falla `validateDocument`, el error es `INVALID_INPUT` con los `issues` que genere esa función.
- Los mismos esquemas sirven para la **salida estructurada de Claude** (`zodOutputFormat` del SDK o `z.toJSONSchema`), ADR 0001 D6.

### D4. `main`: despacho, validación y errores (`src/main/ipc/`)

| Fichero | Contenido |
|---|---|
| `errors.ts` | `class AppError<E extends IpcErrorCode> extends Error` con `code` y `details` tipados por `IpcErrorDetailsMap`. Los handlers **lanzan** `AppError` para los errores esperables. |
| `dispatch.ts` | Función **pura** (sin `electron`): `dispatch(channel, rawArgs, handlers, options) → Promise<IpcResult>`. |
| `router.ts` | `type IpcHandlers = { [C in IpcChannel]: (input: IpcInput<C>) => IpcOutput<C> \| Promise<IpcOutput<C>> }` y `registerIpcHandlers(ipcMain, handlers, isTrustedSender)`. Recibe `ipcMain` como parámetro (con `import type` de Electron) para poder testearlo con un objeto falso. |
| `emit.ts` | `createEmitter(getMainWebContents)` → `emit<E extends IpcEvent>(event: E, payload: IpcEventPayload<E>)`. |
| `handlers/<dominio>.ts` | `createSongsHandlers(deps)`, `createAiHandlers(deps)`… Reciben sus dependencias (BD, clientes, `emit`) al crearse, para poder testearlos con dobles. |

Como `IpcHandlers` es un tipo mapeado sobre **todos** los canales, **si falta un handler el typecheck falla**.

**Algoritmo de `dispatch`:**
1. Si llegan más de 1 argumento → `INVALID_INPUT`.
2. `ipcContract[channel].input.safeParse(rawArgs[0])`. Si falla → `{ ok: false, error: { code: 'INVALID_INPUT', message, details: { issues } } }`, con `issues` = `{ path: issue.path.join('.'), code: issue.code }`. **Nunca se copian los valores recibidos** (zod 4 no los incluye en `issues`, pero el mensaje técnico tampoco debe incluirlos).
3. Llama al handler con la entrada validada.
4. Si `options.validateOutput` (activo en desarrollo y en tests, desactivado empaquetada), valida la salida con `output.parse`. Si falla, es un bug de `main`: se registra y se devuelve `INTERNAL`.
5. Devuelve `{ ok: true, value }`.
6. Si el handler lanza `AppError` → `{ ok: false, error: { code, message, details } }`. En desarrollo, si el código no está en `errors` del canal, se registra un aviso.
7. Cualquier otra excepción → se registra completa en el log de `main` y se devuelve `{ ok: false, error: { code: 'INTERNAL', message: 'Error interno' } }`, **sin pila ni detalles**.

**Remitente:** `registerIpcHandlers` comprueba `isTrustedSender(event.senderFrame)` (hoy `isAppUrl`, ver ADR 0010) **antes** de `dispatch`. Si falla, **lanza** (el `invoke` se rechaza) y lo registra: un frame ajeno no recibe un sobre con información.

### D5. Preload (`src/preload/`)

| Fichero | Contenido |
|---|---|
| `api.ts` | Función pura `createSonaApi(transport): SonaApi`. Recorre `IPC_CHANNELS` e `IPC_EVENTS` y construye cada método. `transport` = `{ invoke(channel, input?): Promise<unknown>; on(event, listener): Unsubscribe }`. |
| `index.ts` | Implementa `transport` con `ipcRenderer` y hace `contextBridge.exposeInMainWorld('sona', createSonaApi(transport))`. |

Reglas:
- `invoke`: si `input === undefined` llama a `ipcRenderer.invoke(channel)`; si no, a `ipcRenderer.invoke(channel, input)`. **Devuelve el sobre tal cual** (no lanza ni desenvuelve). El preload no valida: valida `main`.
- `on`: envuelve el *listener* como `(_event, payload) => listener(payload)` para **no pasar nunca el `IpcRendererEvent`** (da acceso a `ipcRenderer`), lo registra con `ipcRenderer.on` y devuelve `() => ipcRenderer.removeListener(event, wrapped)`.
- No se expone ningún otro objeto de Electron.

### D6. Eventos, progreso y cancelación

- `main` solo emite a la ventana principal (`mainWindow.webContents.send`). En desarrollo y en tests, `emit` valida el `payload` con `ipcEvents`.
- **Patrón para operaciones largas** (rellenar la ficha, importar, exportar…):
  1. El renderer genera `operationId = crypto.randomUUID()`, se suscribe a `<dominio>:<operación>Progress` y llama al canal con `{ …, operationId }`.
  2. `main` emite `{ operationId, stage, completed, total }` (los campos concretos los define cada canal) mientras trabaja.
  3. El resultado final llega por la promesa del `invoke` (con el mismo sobre).
  4. Para cancelar: canal `<dominio>:cancel` con `{ operationId }`. `main` guarda un `AbortController` por `operationId` y la operación termina con `CANCELLED`.
- **Flujos binarios** (bloques de audio de la ADR 0007): se harán con `MessagePort` y quedan **fuera de este contrato**. Los definirá la ADR de la F2, también con validación en `main` (tipo `Float32Array` y `takeId` UUID).

> **Precisión (2026-12-10, SONA-35): evento de hecho con el estado completo frente a progreso por operación.** "Rellenar la ficha" aparecía arriba como ejemplo de `…Progress`; se resuelve con el otro patrón, que ya usaba `ai:spendChanged`. Los dos son válidos y se elige así:
>
> | | **Evento de hecho con el estado completo** (`<dominio>:<recurso>Changed`) | **Progreso por operación** (`<dominio>:<operación>Progress` + `operationId`) |
> |---|---|---|
> | Cuándo | La operación cambia el estado **guardado** de un recurso con id que una pantalla muestra (ficha, gasto), y el avance se puede expresar como parte de ese estado (`sourceFetch.status = 'fetching'`, fuentes pendientes). | El resultado no es el estado de un recurso guardado (un fichero exportado, un documento importado que aún no existe), o cada llamada es distinta aunque sea sobre lo mismo, o hace falta **cancelar**. |
> | Concurrencia | Una operación por recurso: una segunda llamada recibe la misma promesa. | Varias a la vez, cada una con su `operationId`. |
> | Navegación | El estado sobrevive: una pantalla que se monta a mitad lo recupera con el canal de lectura (`songs:getSheet` incluye `fetching`). | El progreso solo lo ve quien lanzó la operación. |
> | Ejemplos | `songs:sheetChanged`, `ai:spendChanged`. | Importar y exportar (ADR 0005), generar con IA con *streaming* si se quiere cancelar (ADR 0006). |
>
> Reglas del evento de hecho:
> - El *payload* es el **estado completo** (mismo esquema que la salida del canal de lectura), nunca un delta: gana el último que llega. Lleva el id del recurso (`sheet.song.id`) y el renderer **descarta** los de otros recursos.
> - El renderer se suscribe **antes** de llamar al canal de lectura, para no perder un cambio entre medias.
> - `main` lo emite tras **cada** cambio guardado o de estado visible: al empezar, tras cada paso guardado, al terminar, al fallar (vuelve a lo guardado) y tras cada acción de la autora que cambie el recurso. Si el recurso ya no existe, no emite.
> - La promesa del `invoke` devuelve el estado final (igual que el último evento) o el error tipado.
> - Sin cancelación mientras cada paso tenga su propio límite de tiempo (los clientes HTTP de las fuentes lo tienen). Si algún día hace falta, canal `<dominio>:cancel<Operación>` con el **id del recurso**, no un `operationId`.

> **Precisión (2026-12-22, SONA-38): generar con IA en la ficha.** Se usa el evento de hecho, no `…Progress`: el resultado es el estado de la ficha y la autora puede salir y volver. `SongSheet.aiGenerations` lista las generaciones en marcha (`chords`, `context`, `fill`), como mucho una de cada tipo.
>
> - Una generación aparece cuando la llamada sale hacia la API, no antes: `NO_API_KEY`, `BUDGET_EXCEEDED` o `CONFIRMATION_REQUIRED` responden sin emitir ningún evento.
> - Se emite `songs:sheetChanged` al empezar y al acabar, bien o mal. El motivo del fallo solo llega por la promesa del `invoke`: no se guarda en la ficha.
> - Una petición igual a otra en marcha recibe la misma promesa. Con `fill` en marcha, también la reciben `chords` y `context`. Al revés no: `fill` con `chords` o `context` en marcha hace otra llamada, y la interfaz debe evitarlo.
> - Sin cancelación: la pasarela limita la espera de cada petición.
> - El tamaño del estado debe ser razonable para enviarlo varias veces por operación (la ficha con letra y contexto, decenas de KB: sin problema). Si no lo es, se usa `…Progress`.

### D7. Renderer (resumen para `front`)

- `window.sona.<dominio>.<acción>()` devuelve `Promise<IpcChannelResult<C>>`. El renderer comprueba `result.ok` y TypeScript le obliga a tratar los errores que declara el canal.
- `front` crea `src/renderer/src/lib/ipc.ts` con `unwrap(result)` (lanza un `IpcRequestError` propio del renderer con `code` y `details`, útil para flujos con `try`/`catch`) y `src/renderer/src/lib/errorMessages.ts` con `Record<IpcErrorCode, (error) => UiErrorMessage>` (texto en español y acción opcional). Los textos de la ADR 0006 (D1) se mueven ahí.
- Para `INVALID_INPUT` e `INTERNAL`, mensaje genérico ("Algo ha fallado. Vuelve a intentarlo.") y registro en consola: son bugs, no situaciones del usuario.

### D8. Tests

| Dónde (proyecto de Vitest, ADR 0011) | Qué |
|---|---|
| `src/shared/ipc/*.test.ts` (node) | Los canales siguen `<dominio>:<acción>` y coinciden con su clave; `channels.ts` ↔ `contract.ts` en las dos direcciones (también en ejecución); los `errors` de cada canal están en `IPC_ERROR_CODES`; **ejemplos válidos e inválidos** de cada esquema (*fixtures*); los ejemplos válidos sobreviven a `structuredClone` sin cambios. |
| `src/main/ipc/dispatch.test.ts` (node) | Entrada válida → `ok`; entrada inválida → `INVALID_INPUT` **sin los valores recibidos** en el resultado; más de un argumento → `INVALID_INPUT`; `AppError` → su código y `details`; excepción cualquiera → `INTERNAL` sin pila; salida incorrecta con `validateOutput` → `INTERNAL`. |
| `src/main/ipc/router.test.ts` (node) | Con un `ipcMain` falso: se registran exactamente `ALL_IPC_CHANNELS`; un remitente no fiable hace que se rechace sin llamar al handler. |
| `src/main/ipc/handlers/*.test.ts` (node) | Cada handler con sus dependencias falsas o con SQLite en memoria (ADR 0009). |
| `src/preload/api.test.ts` (node) | Con un `transport` falso: cada método llama a su canal; sin entrada no se envía argumento; `on…` entrega solo el `payload` y la baja funciona. |
| Renderer (jsdom) | `window.sona` se sustituye por `createSonaMock()` (ADR 0011). |

### D9. Migración del andamiaje (tarea de `back`, con aviso a `front`)

1. Instalar `zod`, crear `src/shared/ipc/` y borrar `src/shared/ipc.ts`; actualizar los imports (`@shared/ipc/channels`, `@shared/ipc/api`).
2. `app:getVersion` → `{ input: z.void(), output: z.string(), errors: [] }`.
3. Sustituir `validate.ts`/`expectNoArgs` por `dispatch.ts`, y `handle.ts` por `router.ts`. Mantener sus tests adaptados (el de "no incluye los datos recibidos" pasa a `dispatch.test.ts`).
4. Preload con `createSonaApi`.
5. Reglas de ESLint de D1.
6. Avisar a `front`: `getVersion()` devuelve ahora `{ ok: true, value }`; `App.tsx` debe comprobar `result.ok`.

---

## Consecuencias

**Positivas**
- Un único esquema da el tipo en TypeScript, la validación en `main`, los ejemplos de test y el JSON Schema para Claude.
- Los errores esperables (saldo agotado, conflicto de revisión, confirmación necesaria) son valores tipados que el renderer **tiene** que tratar, y llevan sus datos.
- Olvidar un handler, un canal o la traducción de un código es un error de compilación.
- El preload queda mínimo y sin dependencias, compatible con el *sandbox*.
- zod es la librería de validación más demandada del ecosistema TypeScript.

**Negativas / costes**
- El tipo mapeado de `SonaApi` es TypeScript avanzado (tipos de plantilla y claves remapeadas). Se compensa con el test de tipos y con comentarios.
- Validar el documento entero en cada guardado cuesta unos 5 ms por guardado en `main` (medido). Si un día molestara, se puede validar solo en desarrollo o validar por compases.
- El renderer siempre trabaja con sobres (`result.ok`); `unwrap` lo simplifica donde convenga.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Alguien importa `contract.ts` o `zod` desde el preload y el *sandbox* falla al arrancar | Regla de ESLint de D1; además, el preload se carga en cada `npm run dev`, así que el fallo se vería enseguida. |
| Un `message` técnico acaba mostrándose en la interfaz | Regla de D7: la interfaz solo usa `errorMessages.ts`; revisión en los PR de `front`. |
| Cambios incompatibles de zod | Versión fijada con `^4`; Dependabot propone las mayores aparte. |

---

## Respuestas de la autora (2026-12-05)

La autora aceptó todas las recomendaciones.


1. ¿Aceptas **zod 4** como librería de esquemas en todo el proyecto (IPC, documento guardado, salida estructurada de Claude)? Respuesta: **sí**.
2. ¿Te parece bien que los textos de error de la interfaz los escriba `front` a partir de un código (y no `back`)? Respuesta: **sí**.

---

## Fuentes (consultadas el 2026-12-04)

- Electron, `ipcMain.handle` (los errores se serializan y solo llega `message`): https://www.electronjs.org/docs/latest/api/ipc-main
- Electron, `contextBridge` (tipos admitidos, se descartan prototipos y propiedades de `Error`): https://www.electronjs.org/docs/latest/api/context-bridge
- electron-vite, gestión de dependencias (externaliza `dependencies` también en el preload; el *sandbox* necesita empaquetado completo): https://electron-vite.org/guide/dependency-handling
- zod 4: https://zod.dev · JSON Schema: https://zod.dev/json-schema
- `@anthropic-ai/sdk` 1.17.0, `helpers/zod` y `helpers/beta/zod` (`zodOutputFormat`, `betaZodTool`): comprobado en el paquete publicado en npm.
- `electron-trpc`: https://www.npmjs.com/package/electron-trpc
- Versiones y descargas: `npm view` y `https://api.npmjs.org/downloads/point/last-week/<paquete>` (zod, valibot, arktype, @sinclair/typebox, yup, electron-trpc, @trpc/server).
