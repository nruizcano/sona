# 0001 — Stack tecnológico
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación)

## Resolución de la autora (2026-12-04)

- **D1–D7 y D9: aceptadas tal como se recomiendan** (Electron + Web MIDI, React 19 + TS + Vite + Zustand, modelo propio + VexFlow, Tone.js + Tonal, las fuentes de datos propuestas, Claude API, SQLite + Drizzle, electron-vite + electron-builder).
- **D8, repos:** un **único repo**, `sona` (github.com/nruizcano/sona). `sona-front` y `sona-back` dejan de usarse.
- **D8, ubicación:** el repo vive en **`B:\dev\sona`**, fuera de OneDrive, porque la sincronización de OneDrive da problemas con `node_modules`, módulos nativos y `.git`. Cualquier mención a `C:\dev\sona` en este documento debe leerse como `B:\dev\sona`.
- **D8, documentación:** `docs/`, `.claude/agents/` y `CLAUDE.md` viven **dentro del repo**, versionados.
- **D8, entorno:** desarrollo y ejecución **en Windows** (opción A). `npm` siempre desde Windows.
- Las preguntas 5–11 (transcripción, notación, piano, formatos, audio, coste de IA, licencias) no bloquean el stack. Se resolverán con los agentes `producto` y `musicologo`.

> Documento del agente `arquitecto`. Recoge **9 decisiones** relacionadas entre sí. Las decisiones posteriores que modifiquen alguna de ellas irán en ADRs nuevos (0002, 0003…), que marcarán aquí la parte sustituida.
>
> Versiones y descargas consultadas el 2026-12-04 (`npm view` y la API de descargas de npm, última semana). Lo que no se ha podido confirmar en fuentes oficiales aparece marcado como **[sin verificar]**.

---

## Contexto

**Qué hay que construir** (ver `docs/vision.md`): una app de escritorio para Windows con:
1. **Ficha de canción**: tonalidad, tempo, acordes, letra y contexto (historia, curiosidades).
2. **Editor de arreglos**: entrada desde un piano digital MIDI, **transcripción en tiempo real** de lo que se toca a partitura, **edición manual** de la partitura, reproducción y sugerencias de una IA bajo demanda (acordes, rearmonizaciones, ornamentos).
3. Más adelante: composición original y aprendizaje guiado.

**Restricciones y criterios** que guían todas las decisiones:

| Criterio | Implicación |
|---|---|
| La autora es desarrolladora web (HTML/CSS/JS/TS) | Preferimos un stack 100 % TypeScript. Si una pieza obliga a usar otro lenguaje (Rust, C#), el coste se indica de forma explícita. |
| **Popularidad y empleabilidad** (criterio nuevo de la autora) | El proyecto también le sirve de práctica profesional. **Si dos opciones encajan de forma parecida, se elige la más demandada en el mercado.** Si la más popular encaja claramente peor, se dice y se explica el coste de cada opción. Cada decisión lleva una línea "Popularidad/empleabilidad" basada en datos actuales. |
| Uso personal en un único PC con Windows (de momento) | No hace falta firmar el código, tener un servidor ni ofrecer varias cuentas. Se puede aceptar algún aviso de SmartScreen. Algunas licencias (AGPL, uso personal de letras) dan menos problemas que en un producto distribuido, pero se señalan por si en el futuro se distribuye. |
| Desarrolla en WSL2, pero el piano MIDI está conectado a Windows | **La app tiene que ejecutarse en Windows**, no dentro de WSL (ver D8). |
| Partitura editable y escrita en directo | Descarta las soluciones que solo sirven para mostrar partituras (ver D3). |

**Fuentes de popularidad usadas** (resumen; detalles en cada decisión):
- Encuesta de Stack Overflow 2026 (publicada el 2026-10-06; datos de frameworks web según resúmenes de terceros **[sin verificar en la tabla oficial]**): React 41,5 %, Vue 17,2 %, Angular 16,0 %, Svelte 7,8 %. JavaScript es el lenguaje más usado (62 %).
- State of JS 2025 (publicada en marzo de 2026): React es el framework más usado (83,6 % de uso), aunque la satisfacción ha bajado.
- Descargas semanales en npm (2026-12-04): se indican en cada decisión.
- Ofertas de empleo: **no se han encontrado datos fiables y actuales** que comparen ofertas de Electron y Tauri. Se usan como indicador aproximado las descargas y el tamaño del ecosistema.

---

## Opciones consideradas

### D1 — Framework de escritorio y entrada MIDI

| | **Electron 45** (45.6.1, MIT) | **Tauri 2** (CLI 2.13.0, MIT/Apache) | **.NET (WPF/WinUI 3) + WebView2** |
|---|---|---|---|
| Lenguaje del "back" | TypeScript (Node.js) | **Rust** | **C#** |
| Motor web | Chromium incluido en la app (misma versión siempre) | WebView2 del sistema (Edge/Chromium; se actualiza solo) | WebView2 |
| **Web MIDI** | **Funciona y está documentado.** `session.setPermissionRequestHandler` y `setPermissionCheckHandler` aceptan los permisos `midi` y `midiSysex` (documentación oficial de Electron). Se concede automáticamente en código y no aparece ningún diálogo. | **Incierto.** El enum oficial de permisos de WebView2 solo incluye `MidiSystemExclusiveMessages` (SysEx) y no tiene un permiso para MIDI simple. Desde Chrome 124 todo Web MIDI pide permiso, y no está documentado cómo lo trata WebView2. `tauri-runtime-wry` 2.12 (sep. 2026) ya expone un *permission handler* con tipo `Midi`, así que es probable que se pueda conceder, pero **no se ha encontrado ninguna confirmación práctica** y haría falta una prueba de concepto (*spike*). | Igual que Tauri: mismo WebView2 y mismas dudas. MIDI nativo con Windows MIDI Services SDK en C#. |
| Alternativa nativa | No hace falta (existen módulos nativos de Node, pero no se necesitan) | `midir` 0.11 (Rust) mediante comandos propios o `tauri-plugin-midi` 0.2.0 (rellena la API Web MIDI desde Rust). Ese plugin es **muy pequeño** (unas 12 estrellas, descrito como "WIP"). | SDK de Windows MIDI Services (MIDI 2.0, marcas de tiempo) |
| Latencia de entrada | Web MIDI en Chromium entrega `event.timeStamp` en alta resolución, así que la transcripción usa la marca de tiempo del evento y no el momento en que se pinta en pantalla. Unos pocos ms de diferencia no se notan, porque **el sonido lo produce el propio piano**. | `midir` es nativo, pero cada nota pasa por IPC de Rust a JS (normalmente menos de 1–2 ms). En la práctica es equivalente. | La mejor en teoría. Irrelevante para este caso de uso. |
| Tamaño del instalador | ~100 MB o más | ~5–15 MB | Variable |
| Curva para la autora | **Baja**: todo es TS y el proceso principal es Node | **Media-alta**: Rust para SQLite, secretos y HTTP (o plugins oficiales que lo ocultan) | **Alta**: C#/XAML |
| Popularidad/empleabilidad | `electron`: **13,3 M descargas/semana**. Se usa en VS Code, Slack, Discord, Teams (versión anterior), Figma desktop… Es el estándar de facto en escritorio con tecnologías web. | `@tauri-apps/api`: 5,4 M/semana. Crece rápido y despierta mucho interés, pero el ecosistema y el número de ofertas son menores (no hay cifras fiables de ofertas). | ASP.NET/C# tiene mucha demanda, pero es otro perfil profesional (no web front). |

**Sobre la latencia, para la autora:** en este proyecto la latencia "crítica" (pulsar una tecla y oír el sonido) la resuelve el piano digital, que suena por sí mismo. Sona solo tiene que **anotar** lo que se toca. Para eso lo importante es la **precisión de la marca de tiempo** de cada nota (la dan tanto Web MIDI como midir), no pintar la nota en 1 ms. Un retraso visual de 10–30 ms es imperceptible. Solo si en el futuro Sona tuviera que *sonar* en directo al tocar (por ejemplo, con otro instrumento virtual) importaría la latencia de salida de audio de Chromium en Windows (WASAPI compartido, del orden de decenas de ms **[sin verificar en mediciones propias]**).

**Nota sobre Windows MIDI Services:** Windows 11 (24H2 y posteriores) está migrando a la nueva pila de MIDI. Las API antiguas (WinMM y WinRT, que son las que usa Chromium) pasan por el nuevo servicio. Microsoft tuvo en 2026 un error de marcas de tiempo en WinRT MIDI 1.0 (corrección desplegada desde el 2026-04-30). Hay que probarlo en el PC de la autora en el primer *spike*. Una ventaja es que el nuevo servicio es **multicliente**: Sona podría compartir el piano con otra aplicación, como un DAW.

**Recomendación D1: Electron.** Encaja mejor (Web MIDI documentado, todo en TypeScript) **y además** es la opción más popular, así que los dos criterios apuntan en la misma dirección. El coste de Electron es el tamaño (~100 MB) y el consumo de memoria, que no importan en un PC personal. Tauri sería la alternativa si la autora quisiera aprender Rust a propósito; en ese caso habría que dedicar 1–2 días a un *spike* de Web MIDI en WebView2 antes de comprometerse.

---

### D2 — Framework de UI y lenguaje

| | **React 19** (19.3.1) | **Svelte 5** (5.60.2) | **Vue 3** (3.5.47) |
|---|---|---|---|
| Encaje | Muy bueno. Para la partitura usaremos un componente "isla" que dibuja con VexFlow sobre SVG y que React no reconcilia nodo a nodo (React solo controla el contenedor). | Muy bueno; el modelo reactivo es muy cómodo para estados que cambian en tiempo real (notas entrando). | Muy bueno. |
| Rendimiento en tiempo real | Suficiente si el estado "caliente" (notas en curso) vive fuera de React (store externo + `useSyncExternalStore`, o Zustand con selectores). | El mejor de los tres de serie. | Bueno. |
| Ecosistema | El más amplio (componentes, testing, ejemplos con VexFlow y Tone.js). | Menor. | Amplio. |
| Popularidad/empleabilidad | **El líder claro**: 271 M descargas/semana; 41,5 % en Stack Overflow 2026; 83,6 % de uso en State of JS 2025. | 10,4 M/semana; 7,8 % en SO 2026 (el único que sube); la opinión positiva en State of JS baja (del 44,7 % en 2023 al 29,2 % en 2025). | 27 M/semana; 17,2 % en SO 2026. |

Complementos propuestos (todos con mucha demanda): **TypeScript** estricto, **Vite 8** (8.4.1) como bundler, **Zustand 5** (5.1.0, 95 M/semana) para el estado global, **Vitest** para tests y React Testing Library.

**Recomendación D2: React + TypeScript + Vite + Zustand.** Svelte encaja un poco mejor para el tiempo real, pero la diferencia se compensa con un patrón conocido (estado caliente fuera del árbol de React). Como el encaje es parecido, gana la opción más demandada.

---

### D3 — Modelo de datos de la partitura y renderizado/edición

Esta es **la decisión con más riesgo técnico** del proyecto. Ninguna librería JS ofrece hoy un "editor de partituras" completo listo para usar. Hay que elegir qué parte se construye a mano.

Requisitos: (a) mostrar un sistema de piano (pentagramas de clave de sol y de fa), (b) **añadir notas en directo** mientras se toca, (c) **editar** (seleccionar, cambiar alturas y duraciones, borrar, ligar…), (d) importar y exportar a un formato estándar (MusicXML para abrirlo en MuseScore, y MIDI), (e) poder enviarla al LLM en un formato que entienda bien.

| | **A. Modelo propio en TS + VexFlow 5** | **B. MusicXML + OpenSheetMusicDisplay 3** | **C. MEI + Verovio 6** | **D. ABC + abcjs 6** |
|---|---|---|---|---|
| Versión/licencia | `vexflow` 5.11.0, MIT (nov. 2026) | `opensheetmusicdisplay` 3.0.0, BSD-3 (2026-11-21) | `verovio` 6.4.1, **LGPL-3.0** (WASM) | `abcjs` 6.7.3, MIT |
| Qué es | Motor de **dibujo** de bajo nivel: tú le das pentagramas, notas y duraciones, y él las dibuja. | **Visor** de MusicXML (usa VexFlow por dentro). | Motor de grabado de calidad editorial, en C++ compilado a WASM. | Notación en texto (ABC) con renderizador y editor de texto en vivo. |
| Edición | Total, porque el modelo es nuestro. Hay que programar la selección, el cursor y los atajos. | **No tiene API de edición** (las notas de la 3.0 hablan de renderizado, cursores y carga, no de edición). Para editar habría que modificar el XML y volver a renderizarlo **todo**. | Tiene funciones de edición experimentales y limitadas **[sin verificar el estado en la 6.x]**. El modelo sería MEI (XML), que no es cómodo de manipular desde TS. | Se edita el texto y se vuelve a dibujar. Muy rápido en piezas cortas, pero la interacción con el ratón sobre las notas es limitada. |
| Tiempo real | Bueno: se vuelve a dibujar solo el compás o sistema que cambia. | Malo: volver a maquetar la partitura entera en cada nota. | Medio: el WASM es rápido, pero también vuelve a maquetar. | Bueno con partituras pequeñas. |
| Maquetación (saltos de línea, sistemas) | **La hacemos nosotros** (VexFlow formatea dentro de cada pentagrama; repartir los compases en sistemas es código propio). | Automática y buena. | Automática y excelente. | Automática y correcta. |
| Notación de piano compleja (voces, ligaduras entre compases, tresillos) | Soportada por VexFlow, pero con trabajo. | Buena. | La mejor. | Limitada para arreglos de piano densos. |
| Compatibilidad con el LLM | Usamos JSON propio o un formato de texto compacto que diseñemos. | MusicXML es muy extenso (muchos tokens). | MEI, igual de extenso. | **Excelente**: el ABC es compacto y los LLM lo manejan bien. |
| Popularidad/empleabilidad | 102 k descargas/semana | 164 k/semana | 32 k/semana | 182 k/semana |

**Sobre la popularidad:** todas son librerías de nicho y ninguna aparece en las ofertas de empleo. Aquí el criterio de empleabilidad **no decide nada**. Lo que sí es empleable es *cómo* se construye: modelar un dominio en TypeScript, diseñar un estado inmutable con deshacer/rehacer y escribir tests. La opción A ejercita justo eso.

**Recomendación D3: opción A, con un modelo propio en TypeScript como fuente de verdad, VexFlow 5 para dibujar y MusicXML/MIDI solo como formatos de intercambio.**
- Modelo de dominio (en `shared/`): `Score → Staff (mano derecha / mano izquierda) → Measure → Voice → Event (nota/acorde/silencio)`, con duraciones **racionales** (por ejemplo, 1/4, 1/8, 1/12 para tresillos) y alturas como número MIDI más ortografía (C#/Db) calculada con Tonal según la tonalidad. El `musicologo` debería revisar este modelo.
- **Transcripción en directo:** no hace falta ninguna IA. Es un problema de **cuantización**: notas MIDI con marca de tiempo, más un tempo o metrónomo conocido, ajustadas a una rejilla. Propuesta para el MVP: durante la toma se ve un *piano roll* en vivo y la partitura de cada **compás terminado**. Al acabar, se puede volver a cuantizar con otra rejilla y corregir a mano.
- **Exportar e importar MusicXML** (para MuseScore) se programa como un serializador propio. Para MIDI: `@tonejs/midi` (2.0.28, MIT; sin cambios desde 2022 pero estable) o `midi-file`.
- **Plan B:** OSMD se puede usar en una vista de solo lectura para **importar** partituras MusicXML externas y mostrarlas. Si la opción A resultara demasiado costosa, la alternativa sería Verovio (asumiendo la LGPL).
- **Coste reconocido:** la maquetación en sistemas, la selección y la edición son semanas de trabajo. Conviene acotar el alcance de la notación del MVP con la autora.

---

### D4 — Reproducción de audio y teoría musical

**Audio**

| | **Tone.js 15** (15.1.22, MIT) | **smplr** (1.3.0, MIT) | soundfont-player |
|---|---|---|---|
| Qué aporta | Framework completo sobre Web Audio: **Transport** (tempo, compás, bucle), metrónomo, programación de eventos precisa, `Sampler`, efectos. | Instrumentos con muestras listos para usar (piano Salamander, soundfonts GM, etc.) con API sencilla. | Cargar soundfonts. |
| Estado | Activo (publicado 2026-12-04). | Activo (publicado 2026-11-30). | **Abandonado** (2022); su sucesor es smplr. |
| Encaje | Reproducir partitura con cursor, metrónomo durante la grabación, bucles para practicar. | Mejor sonido de piano "de serie". | — |
| Popularidad | 392 k/semana | 70 k/semana | — |

**Recomendación audio: Tone.js** como motor (Transport, metrónomo, programación de eventos) con las **muestras de Salamander Grand Piano empaquetadas en local** (funciona sin conexión). Si el sonido no convence, smplr puede compartir el mismo `AudioContext`. Tone.js encaja igual de bien o mejor y es más popular.

> **Precisión (2026-12-27, SONA-68).** Las muestras salen del paquete de npm `@audio-samples/piano-velocity8`: 30 grabaciones en Ogg (una cada tercera menor), con una sola intensidad. Ocupan 5 MB en el instalador; Tone.js, unos 0,9 MB más, que se cargan al reproducir por primera vez. El paquete lleva licencia MIT, pero las grabaciones son **CC BY 3.0** (Alexander Holm): el crédito está en Ajustes › Acerca de. Las sirve y las copia un *plugin* de `electron.vite.config.ts`, así que no están en el repo ni en `public/` (ADR 0010).

**Teoría musical**

| | **Tonal** (`tonal` 6.19.1, MIT) | teoria.js | Implementación propia |
|---|---|---|---|
| Estado | Activo (dic. 2026). Ojo: el paquete actual es `tonal`; `@tonaljs/tonal` es el nombre antiguo (última versión en 2023). | Sin mantenimiento **[sin verificar la fecha exacta]** | — |
| Aporta | Escalas, acordes, intervalos, tonalidades, `Chord.detect` (detectar el acorde a partir de las notas tocadas), ortografía enarmónica, progresiones en números romanos. | Similar, pero más antiguo. | Control total. |

**Recomendación teoría: Tonal.** No hay alternativa viva comparable. Además, permite **detectar los acordes de lo que toca la autora**, que es una fuente de "acordes" fiable y gratuita (ver D5).

Popularidad/empleabilidad: son nichos (Tone.js es el más conocido en audio web). Lo empleable es la **Web Audio API** y la programación de eventos con tiempos precisos, que se ejercitan con Tone.js.

---

### D5 — Fuentes de datos de canciones

Conclusión general: **no existe una API única, gratuita y legal que dé tonalidad, tempo, acordes, letra y contexto.** Proponemos combinar varias fuentes y guardar siempre de dónde sale cada dato y con qué confianza, para que la autora valide lo dudoso.

| Dato | Fuente | Estado y restricciones (verificado 2026-12) | Recomendación |
|---|---|---|---|
| Identificación (artista, título, álbum, fecha, ISRC) | **MusicBrainz API** | Gratuita. **1 petición/s por IP** como máximo y `User-Agent` obligatorio con nombre de la app y contacto (si no, bloquean la IP). Datos principales con licencia CC0. | **Sí**: el identificador MBID es la clave de la canción en nuestra BD. |
| Tonalidad y tempo | Spotify `audio-features` / `audio-analysis` | **Deprecado** desde nov. 2024 para apps nuevas (las llamadas devuelven 403). No se ha encontrado ninguna reactivación en 2026. | **Descartada.** |
| Tonalidad y tempo | **GetSongBPM API** | Gratuita con clave. Devuelve tempo, compás y tonalidad. **Exige un enlace visible a GetSongBPM.com** incluso para uso privado, o pueden suspender la cuenta. Base de datos CC BY 4.0. | **Sí**, con un crédito y enlace en la pantalla "Acerca de" (pendiente de confirmar con la autora si basta). |
| Tonalidad y tempo | AcousticBrainz | Cerrado (dejó de aceptar datos en 2022; solo quedan volcados estáticos) **[sin verificar en esta sesión]**. | No. |
| Tonalidad, tempo y acordes por análisis de audio local | **Essentia.js** | **AGPL-3.0** y **sin publicaciones desde 2022** (0.1.3). Necesita un fichero de audio de la canción. | Solo como opción futura. Con AGPL, aceptable mientras sea de uso personal. |
| Transcripción de audio a MIDI | Basic Pitch (Spotify) | `@spotify/basic-pitch` 1.0.1, Apache-2.0 (última versión en 2025). Transcribe notas, no acordes. | Opción futura ("sacar las notas de una grabación"). |
| Acordes | Ultimate Guitar, Chordify | **No tienen API pública**. Extraer los datos de sus webs (*scraping*) va contra sus términos. | No. |
| Acordes | **Lo que toca la autora + Tonal `Chord.detect`** | Gratis y fiable, porque es su propia interpretación. | **Sí** (fuente principal en el editor). |
| Acordes | **LLM** (Claude) | Conoce las progresiones de muchas canciones populares, pero **puede inventarse datos**. | **Sí**, marcado como "sugerido por IA; verificar". |
| Letra | **LRCLIB** | Gratuita, sin clave, código abierto, con letras sincronizadas (LRC) colaborativas. La cobertura no es completa. Los **derechos** de las letras siguen siendo de sus titulares. | **Sí**, para uso personal y sin redistribuir. Si no hay resultado, la autora pega la letra a mano. |
| Letra | Musixmatch API | El plan gratuito solo devuelve un **fragmento (~30 %)**; la letra completa requiere una licencia comercial **[cifra de fuentes secundarias]**. | No. |
| Letra | Genius API | La API **no devuelve el texto de la letra** (solo la URL). Hacer *scraping* incumple los términos **[fuentes secundarias]**. Sí devuelve la descripción y las anotaciones de la canción. | Solo como posible fuente de **contexto**, no de letra. |
| Contexto e historia | **Wikipedia / Wikidata** (API REST de MediaWiki) | Gratuita. Licencia CC BY-SA (hay que **citar la fuente**). Política de `User-Agent` similar a la de MusicBrainz. | **Sí.** |
| Contexto e historia | **Claude con la herramienta *web search*** | El modelo busca y resume **con citas**. Tiene coste por búsqueda **[consultar la tarifa vigente]**. | **Sí**: genera el texto de "Contexto" con enlaces a las fuentes, y la ficha se guarda en caché para no repetir la búsqueda. |

**Qué puede cubrir un LLM y qué no:** sirve para redactar el contexto (con búsqueda web y citas), proponer acordes, tonalidad y tempo aproximados de canciones conocidas, y sugerir arreglos. No sirve como fuente fiable de la letra (riesgo de inventarla y problemas de derechos de autor) ni de datos exactos sin comprobar.

**Recomendación D5:** MusicBrainz (identificador) + GetSongBPM (tonalidad y tempo) + LRCLIB (letra) + Wikipedia (contexto) + Claude con búsqueda web (síntesis y acordes sugeridos), y la **verificación al tocar** (Tonal sobre la entrada MIDI). Todas las llamadas salen del proceso "back" y se guardan en caché en SQLite. Popularidad/empleabilidad: consumir APIs REST de terceros (límites de peticiones, caché, reintentos, licencias) es una habilidad muy demandada, sea cual sea la API concreta.

---

### D6 — Integración con LLM y gestión de la API key

**Modelos actuales** (documentación oficial, 2026-12):

| Modelo | ID | Precio entrada/salida por MTok | Uso propuesto en Sona |
|---|---|---|---|
| Claude Haiku 5.5 | `claude-haiku-5-5` | desde $0,10 / $0,50 | Extracción y normalización (por ejemplo, limpiar metadatos, clasificar) |
| **Claude Sonnet 5.5** | `claude-sonnet-5-5` | $2 / $10 | **Modelo por defecto** para las sugerencias (acordes, rearmonización, ornamentos) y la ficha de contexto |
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | Bajo demanda: "piensa a fondo este arreglo" |

Todos tienen 1 M de tokens de contexto y pensamiento adaptativo. Se recomienda **salida estructurada con *tool use* y JSON Schema**, para que las sugerencias lleguen ya en nuestro modelo de dominio (por ejemplo, `{compás, acordeOriginal, acordePropuesto, explicación}`), y **prompt caching** para no reenviar la ficha de la canción en cada petición. SDK: `@anthropic-ai/sdk` 1.17.0 (Apache-2.0, 76 M descargas/semana).

**Dónde se hace la llamada:** siempre en el **proceso principal** (back). La clave **nunca llega al renderer**: el front pide `suggestions.request(...)` por IPC.

**Dónde se guarda la clave:**

| | **`safeStorage` de Electron (API asíncrona)** | Credential Manager de Windows (`@napi-rs/keyring` u otro) | Variable de entorno o `.env` |
|---|---|---|---|
| Cómo funciona | Cifra con **DPAPI** (ligado al usuario de Windows). El texto cifrado se guarda en la BD o en un fichero. | Lo guarda el almacén de credenciales del sistema. | Texto plano. |
| Estado | La API **síncrona** (`encryptString`/`decryptString`) está **deprecada en Electron 45 y se eliminará en la 46**. Hay que usar `encryptStringAsync`/`decryptStringAsync`. | `keytar`, la opción clásica, está archivado **[sin verificar en esta sesión]**. `@napi-rs/keyring` es la alternativa habitual (módulo nativo). | — |
| Encaje | Incluido en Electron, sin dependencias. Protege frente a otros usuarios, **no** frente a otras apps de la misma sesión (ningún mecanismo local lo hace del todo). | Equivalente en seguridad; añade un módulo nativo. | Solo para desarrollo. |

**Recomendación D6:** Claude API desde el proceso principal con `@anthropic-ai/sdk`, Sonnet 5.5 por defecto y modelo configurable; la clave se introduce en una pantalla de Ajustes y se cifra con **`safeStorage` asíncrono**. Conviene además configurar un **límite de gasto** en la consola de Anthropic. Popularidad/empleabilidad: integrar LLMs con salidas estructuradas, *tool use* y caché es hoy una de las habilidades más buscadas, y el SDK de Anthropic es de los más usados (76 M/semana).

---

### D7 — Persistencia local

| | **SQLite (`better-sqlite3`) + Drizzle ORM** | Ficheros JSON/MusicXML en carpetas | IndexedDB (Dexie) en el renderer |
|---|---|---|---|
| Versión | `better-sqlite3` 13.2.0 (MIT, 17 M/semana); `drizzle-orm` 0.45.4 (Apache-2.0, 50 M/semana; todavía 0.x) | — | `dexie` 4.4.7 |
| Encaje | Consultas ("canciones en Re menor", "arreglos sin terminar"), caché de APIs, migraciones, transacciones. Un único fichero fácil de copiar como backup. | Muy simple y legible, versionable con git. Las búsquedas y el caché se complican. | Vive dentro del perfil de Chromium: difícil de copiar y de inspeccionar. Mezcla persistencia con front. |
| Riesgos | Es un **módulo nativo**: hay que recompilarlo para Electron (lo automatiza `@electron/rebuild`/electron-builder) e instalarlo **desde Windows** (ver D8). | Escrituras concurrentes y corrupción a mitad de escritura (se evita escribiendo en un fichero temporal y renombrándolo). | — |
| Popularidad/empleabilidad | SQL + ORM con tipos es una habilidad muy demandada; Drizzle es el ORM TS con más crecimiento. | Baja. | Media. |

Alternativa a vigilar: `node:sqlite` (integrado en Node, sin módulo nativo). Su estabilidad y su disponibilidad en el Node que trae Electron 45 están **[sin verificar]**. Si se confirma, sustituiría a `better-sqlite3` sin cambiar Drizzle.

**Recomendación D7: SQLite (better-sqlite3) + Drizzle** en el proceso principal. Tablas: canciones (MBID, metadatos y procedencia de cada dato), caché de APIs con fecha de caducidad, arreglos y versiones. La **partitura se guarda como JSON del modelo de dominio** (columna JSON, con un número de versión del esquema), y **MusicXML/MIDI solo se generan al exportar**. Ajustes (incluida la clave cifrada) en una tabla `settings`.

---

### D8 — Estructura de repositorios y entorno de desarrollo

**Qué es front y qué es back en Electron:** no hay un servidor remoto. El "back" es el **proceso principal** de Electron (Node.js) y el "front" es el **renderer** (la ventana con React). Se comunican por IPC a través de un `preload` que expone una API tipada (`window.sona.*`). Viven en el mismo programa, se compilan juntos y se publican en la misma versión.

| | **Monorepo único (`sona`)** | Mantener `sona-front` + `sona-back` |
|---|---|---|
| Contrato IPC | Los tipos compartidos (`shared/`) se importan directamente y el compilador detecta las roturas. | Hay que publicar un paquete de tipos o duplicarlos, y se desincronizan. |
| Build y empaquetado | Un único `npm run dev` y un único instalador. | Hay que coordinar dos repos para generar un solo ejecutable. |
| Agentes front/back | Cada uno trabaja en sus carpetas, con límites claros. | Separación física, pero artificial. |
| Popularidad | Los monorepos son lo habitual en la industria para apps de este tipo (las plantillas oficiales de Electron son un único repo). | — |

**Recomendación de repositorio: un único repo** (por ejemplo, renombrar `sona-front` a `sona` y archivar `sona-back`, o crear uno nuevo; lo decide la autora). Estructura propuesta (orientativa, la concretan los agentes de código):

```
sona/
  src/
    main/       ← BACK: proceso principal (Node). Ventana, IPC handlers, SQLite/Drizzle,
                  clientes de APIs externas, cliente Claude, safeStorage, import/export de ficheros
    preload/    ← Puente seguro: expone window.sona.* (contextIsolation activado)
    renderer/   ← FRONT: React. Pantallas, partitura (VexFlow), Web MIDI, audio (Tone.js),
                  cuantización en vivo, estado (Zustand)
    shared/     ← Compartido: modelo de dominio (Score, Song…), tipos y esquemas del contrato IPC,
                  utilidades de teoría puras
  resources/    ← muestras de piano, iconos
  docs/ → (se queda en el repo raíz Sona o se mueve aquí; lo decide la autora)
```

**Reparto para los agentes:**
- **Agente front:** `src/renderer/` y la parte de UI de `shared/`. Se ocupa de React, VexFlow, la entrada **Web MIDI** (que vive en el renderer porque es una API web), Tone.js, la cuantización en tiempo real, el editor, deshacer/rehacer y los tests de componentes.
- **Agente back:** `src/main/`, `src/preload/` y el contrato IPC en `shared/`. Se ocupa de la persistencia, las migraciones, los clientes de MusicBrainz, GetSongBPM, LRCLIB, Wikipedia y Claude, los secretos, el sistema de ficheros (exportar MusicXML/MIDI), el empaquetado y la seguridad de Electron (CSP, `contextIsolation`, `sandbox`).
- **Propiedad compartida:** el **modelo de dominio** en `shared/` (con revisión del `musicologo`). Cualquier cambio en el contrato IPC lo propone uno de los dos agentes y lo acepta el otro.

**Entorno de desarrollo: WSL frente a Windows**

El problema: una app Electron arrancada **desde WSL** se ejecuta como app Linux (a través de WSLg) y **no ve el piano**, porque los dispositivos USB y MIDI de Windows no llegan a WSL sin trucos como `usbipd` y configurar ALSA, algo frágil. Además, `better-sqlite3` compilado en WSL produce un binario Linux que no sirve para Windows.

| | **A. Repo en el disco de Windows y Node para Windows** | B. Repo en WSL, ejecutado desde Windows por `\\wsl$` | C. Front en el navegador desde WSL + Electron en Windows |
|---|---|---|---|
| Cómo | `C:\dev\sona`. Node LTS **para Windows**. `npm install` y `npm run dev` desde PowerShell o Windows Terminal. VS Code de Windows. Las herramientas de WSL (git, Claude Code) pueden acceder a `/mnt/c/dev/sona`. | Código en `~/repos`, ejecutado con Node de Windows a través de `\\wsl$`. | El servidor de Vite corre en WSL, y Chrome de Windows abre `localhost:5173`. **Chrome de Windows sí tiene Web MIDI**, así que se puede desarrollar la UI con el piano real. |
| MIDI | Funciona | Funciona | Funciona en el navegador; las funciones del back necesitan Electron. |
| Problemas | El acceso a `/mnt/c` desde WSL es más lento (afecta a git y a herramientas, no a la app). | La vigilancia de ficheros (*watchers*) y los módulos nativos fallan a menudo por `\\wsl$`. **No recomendado.** | Dos entornos y un "back" simulado en el navegador. |

**Recomendación de entorno: A.** **Regla de oro: `npm install` siempre desde Windows** y nunca mezclar `node_modules` instalados desde WSL y desde Windows en la misma carpeta. Opcionalmente, C como ayuda puntual para trabajar en la UI (el front accede al back solo a través de `window.sona`, así que se puede simular con facilidad).

---

### D9 — Empaquetado e instalación en Windows

| | **electron-builder** (26.18.0, MIT) | Electron Forge (8.0.1, oficial) | MSIX / Microsoft Store |
|---|---|---|---|
| Instalador | **NSIS** (`Setup.exe` clásico; permite elegir carpeta), versión portable, MSI. | Squirrel.Windows (se instala sin preguntar en `%LocalAppData%`), WiX/MSI, MSIX. | MSIX (sandbox de la Store). |
| Integración con Vite | Muy buena con `electron-vite` (6.0.0). | Plantilla con plugin de Vite **[estado del plugin sin verificar]**. | — |
| Módulos nativos | Recompila `better-sqlite3` automáticamente. | Igual (`@electron/rebuild`). | — |
| Popularidad | **9,5 M/semana**. | `@electron-forge/core` 1,3 M/semana. | Bajo para este caso. |
| Firma | No es necesaria para uso personal (SmartScreen avisa la primera vez). | Igual. | Obligatoria. |

**Recomendación D9: `electron-vite` (desarrollo y build) + `electron-builder` (instalador NSIS).** Encajan igual que Forge y son claramente más usados. La autoactualización (`electron-updater` con GitHub Releases) se deja para más adelante; con un solo PC no hace falta.

---

## Decisión (propuesta, pendiente de la autora)

| # | Tema | Recomendación | ¿Coincide con la opción más popular? |
|---|---|---|---|
| D1 | Escritorio + MIDI | **Electron 45** + **Web MIDI** en el renderer (permiso `midi` concedido en código) | Sí |
| D2 | UI | **React 19 + TypeScript + Vite 8 + Zustand** | Sí |
| D3 | Partitura | **Modelo propio en TS** + **VexFlow 5** para dibujar; MusicXML/MIDI para intercambio; OSMD como visor de importación (opcional) | No aplica (todas son de nicho) |
| D4 | Audio y teoría | **Tone.js** (+ muestras de Salamander en local; smplr opcional) + **Tonal** | Sí |
| D5 | Datos de canciones | **MusicBrainz + GetSongBPM + LRCLIB + Wikipedia + Claude (búsqueda web)** + detección de acordes con Tonal; Spotify descartado | — |
| D6 | LLM | **Claude API** desde el proceso principal, **Sonnet 5.5** por defecto, salida estructurada; clave cifrada con **`safeStorage` asíncrono** | Sí |
| D7 | Persistencia | **SQLite (better-sqlite3) + Drizzle**; partitura como JSON del dominio | Sí |
| D8 | Repos y entorno | **Monorepo único**; front = `renderer`, back = `main` + `preload`, `shared` común; **desarrollar y ejecutar en Windows** (repo en `C:\`) | Sí |
| D9 | Empaquetado | **electron-vite + electron-builder (NSIS)** | Sí |

### Diagrama de arquitectura

```mermaid
flowchart LR
  piano[[Piano digital<br/>USB-MIDI]] -->|Windows MIDI Services| webmidi

  subgraph app["Sona.exe (Electron)"]
    subgraph renderer["FRONT · renderer (React + TS)"]
      webmidi[Entrada Web MIDI<br/>timestamps]
      quant[Cuantizador<br/>tiempo real]
      store[(Estado Zustand<br/>+ undo/redo)]
      ui[Pantallas:<br/>Ficha · Editor]
      vex[Render partitura<br/>VexFlow 5 · SVG]
      tone[Audio Tone.js<br/>Transport · metrónomo · Sampler]
      tonal[Tonal<br/>teoría · Chord.detect]
      webmidi --> quant --> store
      store --> vex
      store --> tone
      ui <--> store
      tonal -.-> quant
      tonal -.-> ui
    end

    preload{{preload<br/>window.sona.* tipado}}

    subgraph main["BACK · proceso principal (Node + TS)"]
      ipc[IPC handlers]
      repo[Repositorios<br/>Drizzle]
      db[(SQLite<br/>better-sqlite3)]
      sec[safeStorage<br/>DPAPI]
      llm[Cliente Claude<br/>@anthropic-ai/sdk]
      apis[Clientes APIs<br/>+ caché + rate limit]
      files[Import/Export<br/>MusicXML · MIDI]
      ipc --> repo --> db
      ipc --> llm
      ipc --> apis
      ipc --> files
      llm --> sec
    end

    shared[/shared: modelo de dominio<br/>+ contrato IPC/]
    renderer <--> preload <--> ipc
    shared -.-> renderer
    shared -.-> main
  end

  llm -->|HTTPS| claude[(Claude API)]
  apis -->|HTTPS| ext[(MusicBrainz · GetSongBPM<br/>LRCLIB · Wikipedia)]
  files --> fs[(Disco: .musicxml / .mid)]
```

---

## Consecuencias

**Positivas**
- Todo el stack está en **TypeScript**. La autora no tiene que aprender Rust ni C#, y todas las piezas principales (Electron, React, Vite, Zustand, Drizzle/SQL, el SDK de Claude) están entre las más demandadas del mercado.
- Web MIDI funciona en Electron de forma documentada, sin código nativo.
- La partitura es un modelo propio y tipado: es fácil de testear, de enviar al LLM y de convertir a MusicXML/MIDI.
- El back es "local-first" y no necesita ningún servidor.

**Negativas / costes**
- El instalador ocupa más de 100 MB y Electron consume bastante memoria (aceptable en un PC personal).
- **El editor de partituras se construye a mano** sobre VexFlow (maquetación de sistemas, selección, edición). Es el bloque de trabajo más grande y arriesgado.
- Hay que desarrollar y ejecutar en Windows (no en WSL), con la disciplina de `npm install` solo desde Windows.
- Varias fuentes de datos con licencias distintas: hay que guardar la procedencia de cada dato, citar fuentes (Wikipedia CC BY-SA, GetSongBPM) y no redistribuir letras.
- La API de Claude tiene un coste por uso (bajo para una sola usuaria, pero no es cero).

**Riesgos principales y mitigación**

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Complejidad del editor de partituras (sistemas, voces, ligaduras, tresillos) | Alto | Acordar con la autora un alcance mínimo de notación para el MVP; *spike* de VexFlow con un sistema de piano y entrada en vivo en la semana 1; plan B con Verovio. |
| Calidad de la transcripción si se toca con rubato o sin metrónomo | Alto | Grabar con metrónomo (Tone.js), elegir la rejilla de cuantización, volver a cuantizar después y corregir a mano. |
| Web MIDI y Windows MIDI Services en el PC concreto (marcas de tiempo, piano ocupado por otra app, **MIDI por Bluetooth**, que suele funcionar peor) | Medio | *Spike* del día 1: `requestMIDIAccess` en Electron con su piano. Si conecta por Bluetooth, probar también por cable USB. |
| Datos inventados por el LLM (tonalidad, acordes, contexto) | Medio | Marcar la procedencia y la confianza, pedir citas (búsqueda web) y verificar tocando (Tonal). |
| Cambios en APIs de terceros (como pasó con Spotify) | Medio | Clientes aislados tras una interfaz común, caché local y fuentes de respaldo. |
| Módulo nativo `better-sqlite3` y WSL | Bajo-medio | Instalar siempre desde Windows; evaluar `node:sqlite` si se confirma que es estable en Electron. |
| La API síncrona de `safeStorage` desaparece en Electron 46 | Bajo | Usar desde el principio la API asíncrona. |

---

## Preguntas para la autora

1. **Escritorio:** ¿Te parece bien **Electron** (todo en TS y lo más demandado) frente a **Tauri** (más ligero, pero con parte en Rust y Web MIDI sin confirmar en WebView2)? ¿Te interesa aprender Rust con este proyecto, o prefieres centrarte en TS?
2. **UI:** ¿Te encaja **React**, o tienes preferencia o experiencia con Vue o Svelte?
3. **Repos:** ¿Pasamos a **un único repo** (por ejemplo, renombrar `sona-front` a `sona` y archivar `sona-back`)? ¿La carpeta `docs/` se queda en el repo raíz `Sona` o se mueve dentro del repo de código?
4. **Entorno:** ¿Te parece bien tener el repo de código en el disco de Windows (`C:\dev\sona`) y ejecutar `npm` desde PowerShell? ¿Usas VS Code en Windows? ¿Desde dónde quieres lanzar Claude Code (WSL sobre `/mnt/c` o Windows)?
5. **Transcripción en directo:** ¿Qué esperas exactamente: ver la partitura **nota a nota** mientras tocas, o te vale un *piano roll* en vivo con la partitura de cada compás terminado? ¿Te parece bien grabar **con metrónomo**?
6. **Notación del MVP:** ¿Qué es imprescindible al principio (dos pentagramas, acordes, ligaduras, tresillos, varias voces por mano, pedal, dinámicas, cifrado americano encima)?
7. **Piano:** ¿Qué modelo tienes y cómo se conecta (**USB o Bluetooth**)? ¿Lo usas a la vez con otra app (DAW, Synthesia…)?
8. **Formatos:** ¿Usas MuseScore u otro editor? ¿Necesitas importar y exportar MusicXML/MIDI desde el MVP?
9. **Audio de canciones:** ¿Tienes los audios (MP3) de las canciones que versionas? Abriría la puerta al análisis local de tonalidad, tempo y acordes (Essentia, AGPL) o a la transcripción de audio (Basic Pitch) en el futuro.
10. **Coste de la IA:** ¿Qué presupuesto mensual aproximado aceptas para la API de Claude? ¿Te parece bien usar la búsqueda web de Claude (tiene coste por búsqueda) para la ficha de contexto?
11. **Licencias:** ¿Te vale cumplir el requisito de GetSongBPM con un enlace en la pantalla "Acerca de"? ¿Confirmas que las letras serán solo para uso personal (sin compartir ni publicar)?

---

## Fuentes consultadas (2026-12-04)

- Versiones, licencias y descargas: `npm view` y `api.npmjs.org/downloads` (electron, @tauri-apps/cli, @tauri-apps/api, react, vue, svelte, vite, zustand, vexflow, opensheetmusicdisplay, verovio, abcjs, tone, smplr, tonal, @tonaljs/tonal, @tonejs/midi, essentia.js, @spotify/basic-pitch, @anthropic-ai/sdk, better-sqlite3, drizzle-orm, dexie, electron-builder, @electron-forge/cli, electron-vite).
- Electron, permisos `midi`/`midiSysex`: https://www.electronjs.org/docs/latest/api/session
- Electron `safeStorage` (sync deprecado en la 45 y eliminado en la 46): https://www.electronjs.org/docs/latest/api/safe-storage
- WebView2 `CoreWebView2PermissionKind`: https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2permissionkind
- Tauri `tauri-runtime-wry` 2.12.0 (permission handler con `Midi`): https://v2.tauri.app/release/tauri-runtime-wry/v2.12.0/
- `tauri-plugin-midi`: https://docs.rs/crate/tauri-plugin-midi/0.2.0
- Chrome, permiso para todo Web MIDI: https://developer.chrome.com/blog/web-midi-permission-prompt
- Windows MIDI Services: https://microsoft.github.io/MIDI
- OSMD 3.0.0: https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/releases
- Modelos de Claude: https://platform.claude.com/docs/en/about-claude/models/overview
- Spotify, cambios en la Web API (2024-11-27): https://developer.spotify.com/blog/2024-11-27-changes-to-the-web-api
- MusicBrainz, límite de peticiones: https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting
- GetSongBPM API: https://getsongbpm.com/api
- LRCLIB: https://lrclib.net (documentación de la API)
- Stack Overflow Developer Survey 2026: https://stackoverflow.blog/2026/10/06/the-results-of-the-2026-developer-survey-are-here/
- State of JS 2025, frameworks front-end: https://2025.stateofjs.com/en-US/libraries/front-end-frameworks/
