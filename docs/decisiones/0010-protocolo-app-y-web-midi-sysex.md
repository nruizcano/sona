# 0010 — Protocolo propio `app://` para cargar la app y política de Web MIDI (SysEx)
Estado: aceptada
Fecha: 2026-12-04 (propuesta), 2026-12-05 (aceptación)

> Documento del agente `arquitecto`. Agrupa dos temas de seguridad del renderer que se tocan entre sí: **desde dónde se carga la app** (y por tanto cuál es su origen) y **qué permisos de Web MIDI se le conceden a ese origen**. Completa la ADR 0001 (D1) y el andamiaje de `src/main/security/`.
> **Probado de verdad el 2026-12-04** con Electron 45.6.1 en el PC de la autora, en una carpeta temporal fuera del repo: la misma página cargada desde `file://` y desde `app://`, con la misma CSP que `src/renderer/index.html`. El piano estaba apagado, así que no se pudo probar el envío real de mensajes al FP-30X (ver "Lo que no se ha podido probar").

---

## Contexto

- Empaquetada, la app se carga hoy desde `file://…/out/renderer/index.html`. `policy.ts` compara la ruta exacta del `index.html` porque el origen de `file:` es opaco.
- La guía de seguridad de Electron (punto 18) recomienda **no usar `file://`** y servir la app desde un protocolo propio, porque `file://` tiene en Electron más privilegios que en un navegador. Existe un *fuse* (`grantFileProtocolExtraPrivileges`) para quitar esos privilegios, que solo se puede desactivar si la app no se carga desde `file://`.
- Web MIDI: en Electron 45 un `navigator.requestMIDIAccess()` normal llega al *permission handler* como `midiSysex`, así que el andamiaje concede `midi` y `midiSysex` a la URL de la app. Falta decidir si es aceptable y cómo se impide que el front use SysEx.

**Explicación para la autora (SysEx):** los mensajes MIDI normales son notas, pedal, cambios de sonido… Los **System Exclusive (SysEx)** son mensajes propios de cada fabricante que permiten leer y **cambiar la configuración interna** del instrumento. La especificación de Web MIDI advierte de que muchos dispositivos actualizan su *firmware* por SysEx y de que con SysEx se pueden borrar sonidos o ajustes guardados. Sona no necesita SysEx: solo **escucha** lo que se toca.

---

## Pruebas realizadas (2026-12-04, Electron 45.6.1 / Chromium 156)

Una ventana con `contextIsolation`, `sandbox` y la CSP del proyecto (`default-src 'none'; script-src 'self'; connect-src 'self'; …`). Handler de permisos que registra todo lo que llega.

| Prueba | `file://` | `app://sona/` (protocolo propio) |
|---|---|---|
| `location.origin` | `file://` | `app://sona` |
| `isSecureContext` | `true` | `true` (registrado como `secure`) |
| `fetch('./sample.bin')` de un recurso propio (como las muestras de piano de Tone.js) | Funciona | Funciona |
| `audioWorklet.addModule('./worklet.js')` | Funciona | Funciona |
| `localStorage` | Funciona | Funciona |
| **`fetch('file:///C:/Windows/win.ini')`** y `…/drivers/etc/hosts` **con la CSP del proyecto** | **Lee los ficheros** (la CSP `connect-src 'self'` no lo impide) | **Bloqueado** ("Failed to fetch") |
| Lo mismo con `XMLHttpRequest` | **Lee el fichero** | Bloqueado |
| Servir la app desde dentro de un `app.asar` con `protocol.handle` + `net.fetch` | — | Funciona (HTML, módulos JS con `text/javascript`, *worklet* y `fetch`) |
| Ruta con `..%5c..%5c` (barra invertida codificada) | — | Rechazada por la comprobación de rutas (403) |
| `requestMIDIAccess()` | Llega como **`midiSysex`**; detalles: solo `isMainFrame` y `requestingUrl` | Igual, con `requestingUrl: app://sona/index.html` |
| `requestMIDIAccess({ sysex: true })` | Llega **igual** (`midiSysex`, mismos detalles): `main` **no puede distinguirlos** | Igual |
| `MIDIAccess.sysexEnabled` | `false` sin la opción; **`true` con `{ sysex: true }`, sin ningún aviso** | Igual |
| `navigator.permissions.query({ name: 'midi', sysex: true })` | `granted` | `granted` |
| Comprobaciones (`setPermissionCheckHandler`) | Llegan `midi` y `midiSysex` (más `media` y `background-sync`, que se deniegan) | Igual, con `requestingOrigin: app://sona/` |

Además, `new URL('app://sona/index.html').origin` devuelve **`'null'`** en Node (los esquemas propios no son "especiales" en el estándar WHATWG URL): **no se puede comparar por `origin`** en `policy.ts`; hay que comparar `protocol` y `host`.

**Lo que no se ha podido probar:** que un `output.send()` con SysEx **lance `NotAllowedError`** cuando el acceso se pidió sin `sysex` (lo exige la especificación de Web MIDI). No había ninguna salida MIDI disponible (piano apagado y sin sintetizador GS de Windows) y no se quiso enviar nada al piano. Queda como comprobación para el *spike* de MIDI (D7, prueba 4).

Otras apps Electron documentan el mismo comportamiento de `midiSysex` en Electron 39, 44 y 45 (enlaces en Fuentes).

---

## Opciones consideradas

### 1. Cómo se carga la app empaquetada

| | **A. Protocolo propio `app://sona/` (`protocol.handle`)** | B. Seguir con `file://` |
|---|---|---|
| Lectura de ficheros arbitrarios desde el renderer | **Imposible** (probado) | **Posible** con cualquier `fetch`/XHR a `file:///…`, aunque la CSP diga `connect-src 'self'` (probado). Si alguna vez entrara código malicioso en el renderer, podría leer cualquier fichero del usuario. |
| *Fuse* `grantFileProtocolExtraPrivileges` | Se puede **desactivar** | Hay que dejarlo activado |
| Origen y permisos | Origen real y estable (`app://sona`), independiente de la carpeta de instalación: `policy.ts` compara protocolo y host | Hay que comparar la ruta completa del `index.html` (como ahora) |
| CSP `'self'` | Significa "lo que sirve el handler de la app" | En `file://`, `'self'` no protege los ficheros locales (probado) |
| Ficheros del usuario (audio de la F2) | Se pueden servir **por id** desde el mismo handler, sin exponer rutas | El renderer podría pedir cualquier ruta |
| *Service workers* | No se permiten (no se registra `allowServiceWorkers`) | Electron los permite en `file://` con los privilegios extra |
| Complejidad | ~50 líneas en `main` + tests de rutas; registrar el esquema antes de `ready` | Ninguna |
| Desarrollo | Sin cambios: sigue el servidor de Vite (`http://localhost:5173`) | Igual |

**Elegida: A.** El coste es pequeño y cierra un agujero real que se ha demostrado en esta máquina.

### 2. SysEx en Web MIDI

| | **A. Conceder `midi` + `midiSysex` solo al origen de la app y prohibir SysEx en el front (lint + comprobación en ejecución)** | B. Denegar `midiSysex` | C. Interceptar Web MIDI desde el preload |
|---|---|---|---|
| ¿Funciona el MIDI? | Sí | **No**: se rechaza también el MIDI normal (probado en el andamiaje y en otros proyectos) | En teoría sí |
| Protección | El navegador desactiva el envío de SysEx si el acceso se pidió sin `{ sysex: true }` (`sysexEnabled: false`, probado). El front tiene prohibido pedirlo. | — | Con `contextIsolation`, el preload no puede sustituir de forma fiable `navigator.requestMIDIAccess` del mundo de la página; frágil y fácil de saltar |
| Complejidad | Baja | — | Alta |

**Elegida: A.** El riesgo que queda es que código **que se ejecute en el renderer** pida `{ sysex: true }`. Solo puede venir de un error nuestro (lo impiden el lint, la comprobación en ejecución y el test) o de código inyectado, que ya bloquean la CSP (`script-src 'self'`), la ausencia de contenido remoto, el bloqueo de navegación y, con este ADR, el protocolo `app://`.

---

## Decisión

### D1. Esquema `app` (tarea de `back`)

- En `src/main/index.ts`, **antes de `app.whenReady()`**:

```ts
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true, stream: true }
  }
])
```

  - `standard`: URLs relativas, `localStorage`/IndexedDB con origen propio.
  - `secure`: contexto seguro (lo exigen Web MIDI, AudioWorklet y `getUserMedia`).
  - `supportFetchAPI`: `fetch` de las muestras de piano (Tone.js).
  - `stream`: `<audio>`/`<video>` con respuestas en *streaming* (audio de la F2).
  - **No** se activan `bypassCSP`, `allowServiceWorkers` ni `corsEnabled`.
- URL de entrada fuera de desarrollo (también en `npm run preview`): **`app://sona/index.html`**. En desarrollo no cambia (`ELECTRON_RENDERER_URL`).
- En `whenReady`, antes de crear la ventana: `protocol.handle('app', handler)` (sesión por defecto, la que usa la ventana).

### D2. Handler del protocolo

- Lógica pura y testeable en `src/main/security/appProtocol.ts`: `resolveAppAssetPath(requestUrl: string, rootDir: string): { ok: true; filePath: string } | { ok: false; status: 400 | 403 | 404 | 405 }`.
  1. Solo `GET` (si no, 405).
  2. `host` debe ser `sona` (si no, 404).
  3. `pathname` `/` → `/index.html`.
  4. `decodeURIComponent(pathname)`; si lanza → 400. Si contiene `\0` → 400.
  5. `resolved = path.resolve(rootDir, '.' + decoded)`; `rel = path.relative(rootDir, resolved)`. Si `rel` empieza por `..` o es absoluta → **403**. (Cubre `..`, `%2e%2e`, `..\` y `%5c`.)
  6. El prefijo **`/_media/`** queda **reservado** para la F2 (audio del usuario por id, ADR 0007). Hasta entonces devuelve 404. **Nunca** se aceptarán rutas del disco en la URL, solo ids que `main` resuelve con la BD.
- `rootDir = join(__dirname, '../renderer')` (es decir, `out/renderer`, dentro de `app.asar` cuando está empaquetada).
- El handler responde con `net.fetch(pathToFileURL(filePath).href)`. Si el fichero no existe, devuelve 404 (y no deja que `net.fetch` lance).
- **Sin *fallback* de SPA:** una ruta desconocida da 404. El front usa enrutado por *hash* o en memoria (no `history.pushState` con rutas reales). Así recargar nunca pide al handler una ruta inexistente.
- Tests (`appProtocol.test.ts`, entorno node): ruta normal, `/`, `..`, `%2e%2e`, `..%5c`, `%00`, host distinto, `%` mal formado, `/_media/…`.

### D3. `policy.ts`

- `isAppUrl`: se **quita** la rama `file:` y se añade la rama `app:`: `candidate.protocol === 'app:' && candidate.host === entry.host` (comparar `protocol` y `host`, no `origin`, que en Node vale `'null'`). La rama `http(s):` de desarrollo se mantiene.
- Con esto, ninguna URL `file://` se considera de la app: ni navegación, ni permisos, ni remitente IPC.
- Tests: se actualizan las URLs de producción a `app://sona/index.html` y se añaden casos `app://otro/`, `app://sona.evil/` y `file:///…/index.html` (rechazados).

### D4. *Fuses* de Electron (en `electron-builder.yml`)

```yaml
electronFuses:
  runAsNode: false
  enableNodeOptionsEnvironmentVariable: false
  enableNodeCliInspectArguments: false
  enableEmbeddedAsarIntegrityValidation: true
  onlyLoadAppFromAsar: true
  grantFileProtocolExtraPrivileges: false
```

Probado en una app de prueba empaquetada con electron-builder 26.18.0 (con `better-sqlite3` dentro): arranca y funciona (`npx @electron/fuses read` confirma los valores). `back` lo vuelve a comprobar con `npm run build:unpack` en Sona. Estos *fuses* solo cambian el ejecutable empaquetado: `npm run dev` y `check:native` (ADR 0009) no se ven afectados.

### D5. CSP

- Se mantiene la `<meta>` de `src/renderer/index.html` como **única** fuente de la CSP (vale en desarrollo y en `app://`, que es un esquema estándar). No se duplica en cabeceras del handler.
- Con `app://`, `'self'` = `app://sona`. No hay que cambiar ninguna directiva: las muestras de piano se piden a `'self'` y el audio de la F2 vendrá de `/_media/` (mismo origen).

### D6. Recursos estáticos y ficheros locales

- **Muestras de piano** (Salamander, ADR 0001 D4) y otros recursos que pide el renderer: en `src/renderer/public/` (carpeta `public` de Vite). Se sirven en la misma ruta relativa en desarrollo (servidor de Vite) y empaquetada (`app://sona/…`). `resources/` queda para lo que usa `main` (iconos, etc.).
- **MusicXML, MIDI y (F3) PDF:** el renderer **nunca** los carga por URL. `main` los lee y escribe con sus diálogos (ADR 0005) y los datos viajan por IPC (ADR 0008).

### D7. Web MIDI: permisos y prohibición de SysEx

**En `main` (`back`):**
- `GRANTED_PERMISSIONS` sigue siendo `{ 'midi', 'midiSysex' }`, concedidos **solo** si `isAppUrl(requestingUrl)`. Se actualiza el comentario de `policy.ts` con los hallazgos de esta ADR (ambas llamadas llegan como `midiSysex` y no se pueden distinguir).
- La F2 añadirá `media` (solo audio) según la ADR 0007; no cambia nada de esta decisión.

**En el renderer (`front`):**
1. **Módulo único de acceso:** `src/renderer/src/midi/access.ts` exporta `requestMidiInputAccess()`, el **único** sitio que llama a `navigator.requestMIDIAccess`. Lo llama **sin argumentos** y, si `access.sysexEnabled` es `true`, lanza un error y no devuelve el acceso. Expone solo las **entradas** (y el evento `statechange`); **no expone `outputs`**. Sona no envía nada al piano en el MVP.
2. **ESLint** (bloque del renderer en `eslint.config.mjs`; lo añade `front`):

```js
{
  files: ['src/renderer/**/*.{ts,tsx}'],
  ignores: ['src/renderer/src/midi/access.ts'],
  rules: {
    'no-restricted-properties': ['error', {
      object: 'navigator',
      property: 'requestMIDIAccess',
      message: 'Usa requestMidiInputAccess() de src/renderer/src/midi/access.ts (ADR 0010).'
    }]
  }
},
{
  files: ['src/renderer/**/*.{ts,tsx}'],
  rules: {
    'no-restricted-syntax': ['error', {
      selector: "Property[key.name='sysex'], Property[key.value='sysex']",
      message: 'Sona no usa SysEx (ADR 0010).'
    }]
  }
}
```

3. **Test** (jsdom, ADR 0011): con un `navigator.requestMIDIAccess` falso, se comprueba que se llama sin argumentos y que `requestMidiInputAccess()` rechaza un acceso con `sysexEnabled: true`.
4. ***Spike* de MIDI con el FP-30X** (prueba manual): además de lo previsto en las ADRs 0004 y 0007, comprobar con el piano encendido que `sysexEnabled` es `false` y, **solo si hay una salida que no sea el piano** (por ejemplo, el sintetizador GS de Windows), que un `send([0xF0, 0x7E, 0x7F, 0x06, 0x01, 0xF7])` lanza `NotAllowedError`. No enviar nada al piano.
   - **Resultado (SONA-32, 2026-12-07):** con el FP-30X conectado y encendido, en la app (`npm run dev`), `requestMIDIAccess()` sin argumentos devuelve `sysexEnabled: false` (comprobado por la autora desde DevTools). La parte del `send` con SysEx sigue sin probarse: no se usó ninguna salida que no fuera el piano.

- Si algún día hiciera falta salida MIDI (por ejemplo, reproducir la partitura con el sonido del propio piano) o leer ajustes del piano, se decidirá en una ADR nueva, con un filtro de mensajes en un único módulo.

---

## Consecuencias

**Positivas**
- El renderer ya no puede leer ficheros del disco aunque se colara código en él (demostrado que hoy sí puede).
- Origen estable (`app://sona`) para permisos, CSP y almacenamiento.
- *Fuses* endurecidos y alineados con la guía de seguridad de Electron.
- El riesgo de SysEx queda acotado y vigilado por tres mecanismos (lint, comprobación en ejecución y test).

**Negativas / costes**
- Algo más de código en `main` (handler, tests de rutas) y un esquema que hay que registrar antes de `ready`.
- El front no puede usar rutas de URL reales (enrutado por *hash* o en memoria).
- `midiSysex` sigue concedido al origen de la app: la protección frente a SysEx depende del renderer, no de `main`. Es una limitación de Electron 45/Chromium 156 que no se puede evitar hoy.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Un fallo en la comprobación de rutas del handler | Función pura con tests de ataques de rutas; raíz fija en `out/renderer`; sin rutas del disco en la URL. |
| `net.fetch` de ficheros dentro de `app.asar` cambia en una versión de Electron | Probado en 45.6.1; `build:unpack` en cada actualización mayor de Electron. |
| Una actualización de Electron/Chromium cambia cómo llega el permiso de MIDI | Los tests de `policy.ts` fijan el comportamiento esperado; probar MIDI en cada actualización mayor (el piano real lo detecta enseguida). |
| `<audio>` sin búsqueda (*seek*) con `/_media/` en la F2 | `stream: true` ya está; la ADR de la F2 lo comprobará con un WAV largo. |

---

## Respuestas de la autora (2026-12-05)

La autora aceptó todas las recomendaciones.


1. ¿Pasamos a cargar la app desde **`app://sona/`** con los *fuses* endurecidos? Respuesta: **sí**.
2. ¿Aceptas el riesgo residual de tener `midiSysex` concedido (inevitable en Electron 45) con las tres protecciones del front? Respuesta: **sí**.
3. ¿Confirmas que en el MVP Sona **no envía nada al piano** (solo escucha)? Respuesta: **sí**; si quisieras que la partitura suene con el sonido del FP-30X, sería una ADR aparte.

---

## Fuentes (consultadas el 2026-12-04)

- Electron, guía de seguridad (punto 18: evitar `file://` y usar protocolos propios; punto 7: CSP): https://www.electronjs.org/docs/latest/tutorial/security
- Electron, *fuses* (`grantFileProtocolExtraPrivileges` y demás): https://www.electronjs.org/docs/latest/tutorial/fuses
- Electron, `protocol` (`registerSchemesAsPrivileged`, `protocol.handle`, privilegios): https://www.electronjs.org/docs/latest/api/protocol
- Electron, `session` (permisos `midi` y `midiSysex`, `details.requestingUrl`): https://www.electronjs.org/docs/latest/api/session
- electron-builder 26.18.0, opción `electronFuses` (`FuseOptionsV1` en `app-builder-lib/out/configuration.d.ts`).
- Chrome, permiso para todo Web MIDI desde Chrome 124: https://developer.chrome.com/blog/web-midi-permission-prompt
- Web MIDI API, consideraciones de seguridad sobre SysEx y `send()` sin SysEx (`NotAllowedError`): https://webaudio.github.io/web-midi-api/
- Chromium, bloqueo de MIDI sin SysEx (`BlockMidiByDefault`): https://chromium.googlesource.com/chromium/src/+/a24fe88434e36d557fb5cd2f595ae68cd11a7ce6
- Otros proyectos con el mismo comportamiento de `midiSysex`: https://github.com/EndeavorYen/Rexiano/issues/303 (Electron 39), https://github.com/BenItBuhner/Zenium/pull/656 (Electron 44), https://github.com/Back-Road-Creative/band-coach/pull/625 (Electron 45), https://webmidijs.org/docs/going-further/electron/
