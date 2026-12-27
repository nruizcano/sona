# 0003 — Editor y render de la partitura: dos voces, borradores en vista previa y rendimiento del espacio de trabajo
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación)

> Documento del agente `arquitecto`. Concreta la ADR 0001 (D3: VexFlow sobre modelo propio) para el MVP parte 2. Usa el modelo de la ADR 0002.
> Versiones: `vexflow` 5.11.0 (MIT, 2026-11-24, 0,1 M descargas/semana). Comportamiento de varias voces comprobado en el código fuente de VexFlow 5 (`src/stavenote.ts`, `src/formatter.ts`) el 2026-12-04.

---

## Contexto

`producto` pide (por prioridad): el coste de las **dos voces por mano** (H-053), la **vista previa de borradores** con su franja de marcas (H-052) y el **rendimiento** del espacio de trabajo P4 (cascada + piano + partitura en tiempo real, cambio de modo sin perder estado, H-040, H-042).

VexFlow es un motor de **dibujo**: no maqueta sistemas, no selecciona y no edita. Todo eso es código nuestro (ADR 0001). Lo que VexFlow 5 sí resuelve, según su código fuente:
- Varias voces en un pentagrama: `Formatter.joinVoices()` y `format()` alinean las voces por tiempo.
- Colisiones entre voces: `StaveNote.format` desplaza cabezas de nota cuando las dos voces se tocan (segundas, unísonos), y mueve verticalmente los **silencios automáticos** para no chocar con la otra voz; si las dos voces tienen un silencio igual, oculta el de abajo.
- Dirección de plicas: se fija por voz (`stemDirection`); VexFlow solo la cambia por su cuenta en notas sin barra si hay conflicto.
- Gran pentagrama: un `Formatter` con las voces de los dos pentagramas alinea los tiempos entre manos.

## Opciones consideradas

### 1. Dos voces por mano en el MVP

| | **A. Dos voces desde el principio** (decisión de la autora) | B. Una voz con acordes en el MVP y la voz 2 en la F3 |
|---|---|---|
| Modelo | `voices: [Voice] \| [Voice, Voice]` desde la versión 1 (ADR 0002). Sin migración después. | Habría que migrar documentos y reescribir operaciones de edición más tarde. |
| Render | Dos `Voice` de VexFlow por pentagrama, plicas fijas por voz, barras (*beams*) por voz, silencios con posición automática. Riesgo concentrado en casos límite (unísonos, segundas, puntillos en la misma columna). | Más sencillo. |
| Edición | Selector de voz activa; mover a voz 1/2; al crear la voz 2 se rellena con silencios; al vaciarla se elimina. | Más sencilla. |
| MusicXML | `<backup>` y `<voice>`; MuseScore importa y exporta voces sin problema. | Sin `<backup>`. |
| Valor | Es como se escribe un cover a piano (criterio de "hecho" del MVP). | La partitura de un cover queda incorrecta (melodía y acompañamiento mezclados en acordes). |

**Estimación del coste extra de A** (desarrollador a tiempo completo, orden de magnitud): modelo y operaciones +2–3 días; render +3–4 días; edición +3–5 días; MusicXML +2 días; tests +2 días. **Total: +1,5 a 2,5 semanas** sobre un M2 estimado en **15–21,5 semanas** (tabla de Consecuencias), es decir, un **10–15 %**. El riesgo está más en el render y la edición que en el modelo.

**Elegida: A**, con un **spike temprano** (S1, abajo) para confirmar el render antes de construir la edición encima.

### 2. Maquetación (repartir compases en sistemas)

| | **A. Maquetación propia por compás, con caché** | B. Dibujar todo en un único sistema horizontal con *scroll* | C. Usar OSMD o Verovio solo para maquetar |
|---|---|---|---|
| Cómo | Para cada compás se calcula su ancho mínimo (`Formatter.preCalculateMinTotalWidth` con las voces de los dos pentagramas). Se reparten compases en sistemas por ancho disponible (algoritmo voraz) y se justifica cada sistema. | Sin saltos de línea. | Otro motor con su propio modelo. |
| Encaje con P4 | Modo Editar con varios sistemas (H-047 CA5): **sí**. Modo Tocar/Grabar (compases recientes): un solo sistema que avanza. | No cumple H-047 CA5. | Duplica modelos y no permite la edición (ADR 0001). |
| Coste | 3–5 días. | 1 día. | Alto y contrario a la ADR 0001. |

**Elegida: A.**

### 3. Vista previa de borradores y franja de marcas

| | **A. Componer una "vista" del documento con el rango sustituido y dibujarla con el mismo motor** | B. Dibujar el borrador en una capa aparte superpuesta | C. Mostrar el borrador en un panel separado |
|---|---|---|---|
| Cómo | `composeView(doc, { previewDraftId })` devuelve un documento de solo lectura con los compases del rango reemplazados por `draft.content` y marcados como `preview`. El motor de render no sabe nada de borradores. | Otra capa SVG con otro ancho de compás: no cuadra con la partitura. | Fuera del pentagrama: no es lo que pidió la autora ("en lugar de lo actual, resaltada"). |
| Reutilización | La misma función sirve para **escuchar** el borrador (la reproducción también lee la vista), para la **grabación en directo** (ADR 0004) y para la vista previa de **Ajustar pulso**. | — | — |
| Coste | Bajo (la maquetación ya existe). Al cambiar el contenido puede cambiar el ancho de los compases y reflujar el sistema: es aceptable. | Alto. | Bajo, pero no cumple. |

**Elegida: A.**

### 4. Tecnología de dibujo para cascada y piano

| | **A. Canvas 2D con un bucle `requestAnimationFrame`** | B. SVG/DOM con React | C. WebGL (PixiJS) |
|---|---|---|---|
| Cientos de rectángulos a 60 fps | Sobrado. | Con React reconciliando a 60 fps, no. Con manipulación directa del DOM, justo. | Sobrado, pero innecesario. |
| Complejidad | Baja. | Media. | Media (otra librería). |
| Reutilizable para el vídeo MP4 (F4) | **Sí**: el mismo código dibuja fotogramas en un `OffscreenCanvas`. | No. | Sí. |

**Elegida: A.** WebGL solo si una medición real lo justificara.

---

## Decisión

### D1. Motor de render de la partitura (`src/renderer/score/`, `front`)

Tres capas, en este orden:

1. **`composeView(doc, options) → ScoreView`** (pura, en `src/shared/domain/view.ts`): resuelve contexto heredado (tonalidad, compás, tempo) por compás, aplica la vista previa de borrador o la toma en curso, y marca los compases en vista previa.
2. **`layout(view, width, mode) → LayoutResult`** (pura salvo por VexFlow para medir):
   - Por compás, construye las notas de VexFlow y calcula su **ancho mínimo** conjunto (dos pentagramas).
   - **Caché** en un `WeakMap` indexado por el **objeto** compás. Gracias a Immer (ADR 0002), un compás que no cambia conserva su identidad, así que la caché se invalida sola.
   - Reparte en sistemas (voraz) y justifica. Primer compás de cada sistema con clave y armadura.
   - Devuelve la **geometría**: por sistema, su caja; por compás, `{ measureId, systemIndex, x, width }`; por evento, la caja y la nota (para el cursor, la selección, la franja de borradores y el *hit testing*).
3. **`draw(layoutResult, systemsToDraw)`**: un `<svg>` **por sistema**. Solo se redibujan los sistemas cuyos compases cambiaron (por identidad) o cuyo reparto cambió.

Reglas de dibujo de voces (H-053):
- Pentagrama con **una** voz: plicas automáticas.
- Pentagrama con **dos** voces: voz 1 `stemDirection = up`, voz 2 `down`, barras calculadas **por voz**. Reglas de `notacion-mvp.md` (4): voz 2 ausente → no se dibuja nada de ella; silencios de la voz 1 desplazados hacia arriba y de la voz 2 hacia abajo; silencios idénticos en las dos voces → uno solo centrado (deseable); voz 1 vacía con voz 2 presente → silencio de compás arriba. Los `hidden` no se dibujan (`renderOptions.draw = false` o `GhostNote`, a confirmar en S1). Unísono entre voces con cabeza compartida: VexFlow 5 junta cabezas compatibles; si no cubre todos los casos, código propio de `xShift` (S1).
- Agrupación de barras según el compás: función `beamGroups(timeSignature)` en `src/shared/music/` (regla del `musicologo`), usada **también** por el exportador MusicXML para que MuseScore vea lo mismo.
- Ligaduras de prolongación con `StaveTie`, incluidas las que cruzan barra de compás o salto de sistema (se dibujan como dos medias ligaduras).
- **Tresillos (y grupos irregulares) importados:** se **conservan y se dibujan** desde el MVP (decisión de la autora) con `Tuplet` de VexFlow, a partir de `NoteValue.tuplet`. Un grupo se identifica por eventos consecutivos de la misma voz con la misma relación `actual:normal` cuya suma completa el grupo.

### D2. Edición con ratón (`src/renderer/score/edit/`, `front`)

- ***Hit testing* propio** sobre la geometría de `LayoutResult`, no sobre el DOM de VexFlow: clic → evento/nota más cercano; clic en zona vacía → posición del pentagrama (línea/espacio) → altura según la tonalidad. Arrastre vertical → cambio de altura por grados.
- **Selección** = conjunto de ids (notas, eventos) o rango de compases. Vive en un store de UI, fuera del historial.
- **Voz activa** (1 o 2) en la barra del modo Editar (H-053 CA4). Escribir en la voz 2 de un compás que no la tiene crea la voz 2 rellena de silencios (los visibles o no según la regla del `musicologo`).
- Operaciones puras de la ADR 0002 (D4): `setPitch`, `respell`, `setNoteValue` (con consumo/relleno para mantener el invariante), `addNote`, `deleteEvent` (→ silencio), `toggleTie`, `moveToStaff`, `moveToVoice`, `insertMeasures`, `deleteMeasures`, `setKey/Time/TempoAt`.
- **Eventos dentro de un tresillo (MVP):** se puede cambiar la altura, la ortografía, ligar, añadir notas al acorde, borrar (→ silencio con el mismo `NoteValue`, dentro del tresillo) y mover a otro pentagrama o voz **solo si el grupo entero se mueve**. **No** se puede cambiar la duración de un evento del grupo ni crear tresillos: la paleta aparece desactivada sobre ellos con la explicación "Edición de tresillos en la fase 3". Borrar el grupo entero lo sustituye por silencios normales de la misma duración total.
- Sonido al seleccionar (H-048 CA6) con el `Sampler` de Tone.js.

### D3. Borradores en la partitura (H-052)

- **Vista previa:** al seleccionar un borrador, `composeView` sustituye el rango y lo marca. El motor dibuja un rectángulo de fondo (color de resaltado) detrás de esos compases en cada sistema afectado. "Escuchar" reproduce la misma vista desde el inicio del rango.
- **Franja de marcas:** HTML (no SVG), posicionado de forma absoluta encima de **cada sistema** a partir de `LayoutResult` (`x` y `width` de los compases). Un borrador que cruza un salto de sistema se dibuja en dos trozos. Varios borradores en rangos solapados se colocan en **carriles** (asignación voraz por inicio). Clic en una marca → seleccionar borrador; acciones Aceptar/Descartar/Escuchar en la propia marca y en la barra.
- **Contador** en la barra superior a partir de `doc.drafts.length` y "saltar al siguiente" (H-052 CA7): mueve el cursor al ancla y hace *scroll* al sistema.
- En el modo Tocar/Grabar (partitura pequeña) la franja se muestra igual, solo sobre los compases visibles.

### D4. Espacio de trabajo y rendimiento (H-040, H-042)

**Estado, en tres niveles:**

| Nivel | Qué contiene | Dónde | Frecuencia de cambio |
|---|---|---|---|
| Documento | `ScoreDocument` + historial | Zustand + Immer (ADR 0002) | Con cada edición |
| UI | Modo, cursor, selección, voz activa, borrador seleccionado, zoom, panel plegado | Zustand (store aparte) | Con cada interacción |
| **Caliente** | Posición de reproducción, notas sonando, eventos MIDI de la toma en curso | Objeto mutable fuera de React (`hotState`), leído por los bucles `requestAnimationFrame` | 60 veces por segundo o más |

- React **nunca** se re-renderiza a 60 fps. La cascada, el piano y el cursor leen `hotState` en su propio bucle. React solo pinta el armazón y los controles.
- **Cambio de modo sin perder estado:** las tres zonas (partitura, cascada, piano) están **siempre montadas**; cada modo cambia solo la rejilla CSS (tamaños, visibilidad con `display`/`visibility`). Cursor y selección viven en el store de UI, no en componentes (H-040 CA3). Al redimensionar la partitura se rehace la maquetación (la caché de anchos por compás la hace barata).
- **Cascada y piano:** un componente con **Canvas 2D** (respetando `devicePixelRatio`) y un único bucle `requestAnimationFrame`. Al grabar, las notas nacen en la tecla y suben (datos de `hotState`); al reproducir, caen (datos del `ScoreTimeline`). Colores por mano iguales en cascada y piano (H-042 CA3).
- **`ScoreTimeline`** (en `src/shared/domain/timeline.ts`): convierte posiciones del documento (compás + fracción) en segundos y al revés, con los cambios de tempo por compás. Lo usan la reproducción (Tone.js), el cursor, la cascada y el exportador MIDI.
- **Partitura grande (modo Editar):** se dibujan solo los sistemas visibles más uno por arriba y por abajo (`IntersectionObserver`); el resto son contenedores vacíos con su altura calculada.
- **Grabación compás a compás:** al terminar cada compás solo se redibuja el sistema que lo contiene.
- Presupuesto orientativo a validar en S1: maquetar 100 compases en frío < 300 ms; redibujar un sistema < 16 ms; latencia visual tecla → cascada < 1 fotograma (H-042 CA5).

> **Precisión (2026-12-25, SONA-60).** Código: `src/renderer/src/workspace/` y `stores/editorUiStore.ts`.
>
> - `editorUiStore` guarda el modo, el compás del cursor, las notas seleccionadas y la voz activa. Se reinicia al abrir otro arreglo, no al volver al mismo.
> - En Tocar/Grabar la partitura mide 320 px: un sistema entero al tamaño normal. Un sistema muy alto se desplaza.
> - La lectura del arreglo está en `useOpenArrangement`; pasará al `documentStore` con el guardado (SONA-61).

> **Precisión (2026-12-26, SONA-67).** Código: `src/renderer/src/waterfall/`, `workspace/WorkspaceStage.tsx` y `src/shared/domain/timeline.ts`.
>
> - `draw.ts` dibuja a partir de un `StageFrame` (sentido, instante, notas y teclas) y no sabe de dónde sale: sirve para lo tocado, la reproducción y el vídeo.
> - `stageRenderer.ts` tiene el único bucle. Solo corre mientras algo se mueve.
> - `hotState` son, por ahora, las `LiveNotes` de `scenes.ts`. La longitud es lo que se mantiene la tecla, sin contar el pedal.
> - `ScoreTimeline` solo pasa de posición a segundos. El camino contrario se añade con la reproducción (SONA-68), que es quien lo necesita.
> - La cascada elegida se guarda en `settings` (`workspace.waterfallMode`) por el dominio IPC `workspace`.
> - Medido a 2560 px de ancho, con las 88 teclas sonando y unas 700 notas: 8,5 ms entre fotogramas (mediana) y 16,8 ms como mucho. Del mensaje MIDI al fotograma, unos 4 ms en una pantalla de 240 Hz. Se repite en la página de muestra.
> - `clip()` en cada barra rayada era lo más lento: las rayas se calculan ya cortadas.
> - Al cambiar de pantalla, una deja de escuchar el piano y otra empieza. Chromium cierra el puerto más tarde y lo dejaba cerrado: `midi/connection.ts` lo abre otra vez si alguien sigue escuchando.

> **Precisión (2026-12-27, SONA-68).** Código: `src/renderer/src/audio/engine.ts` (el piano), `stores/playbackStore.ts` (qué suena y cuándo) y `score/playhead.ts` (la línea).
>
> - **Manda el reloj del audio.** De él salen las notas, el cursor y la cascada. Lo que se dibuja usa lo que ya se oye (`heard`), descontando el retraso hasta el altavoz: con auriculares Bluetooth se nota.
> - Las notas se programan cada 50 ms con 200 ms de antelación, en vez de con el `Transport` de Tone.js. Así, cambiar el tempo, la mano o el compás sobre la marcha es callar y seguir desde ese punto. Una nota larga que estuviera sonando se corta.
> - `ScoreTimeline.toPosition` pasa de segundos a compás y altura dentro de él. No devuelve una fracción exacta: viene de un reloj.
> - Los *stores* no guardan la posición: `seconds()` y `position()` se leen en cada fotograma. React solo se entera al cambiar de compás.
> - Medido en la app compilada: unos 4 ms entre fotogramas en una pantalla de 240 Hz mientras suena; 32 ms de retraso de audio; alrededor de 1 s en preparar el piano la primera vez.

### D5. Spike S1 de la partitura (al empezar M2, 3–4 días, `front`)

Objetivo: confirmar con VexFlow 5.11 lo que más riesgo tiene antes de construir la edición. **Criterios de salida:**
1. Gran pentagrama de 8 compases en 2 sistemas, con dos voces en ambos pentagramas, barras por voz, puntillos, alteraciones, ligaduras que cruzan barra y salto de sistema.
2. Casos de colisión: segunda entre voces, unísono, silencio de la voz 2 bajo notas agudas de la voz 1, silencio oculto.
3. Ancho mínimo por compás y reparto en sistemas; tiempos medidos para 100 compases.
4. *Hit testing*: clic → id de nota correcto en los casos anteriores.
5. Un compás en vista previa (rectángulo de fondo) y la franja HTML alineada encima.
6. Un tresillo de corcheas importado en la voz 1 con la voz 2 presente (dibujo del corchete y alineación).
7. Casos pedidos por el `musicologo` (`notacion-mvp.md`, 4): **unísono entre voces con cabeza compartida** (misma figura → una cabeza con dos plicas; figuras distintas → dos cabezas juntas), **silencios desplazados por voz** (voz 1 arriba, voz 2 abajo) y fusión de silencios idénticos, **ligadura por nota en un acorde** (solo una nota ligada) y ligadura que **cruza la barra**; curvatura de ligaduras según la voz; puntillo de la voz 2 en el espacio de abajo.

Si S1 falla en 1–2 de forma no resoluble en unos días, se plantea a la autora (con capturas) limitar la voz 2 a ritmos más simples o revisar el plan B de la ADR 0001 (Verovio).

> **Resultado (2026-12-25, SONA-12).** VexFlow 5.12.0 cubre los siete criterios en Electron 45. La autora dio el visto bueno a la lectura de las partituras: **se sigue con VexFlow** y no hace falta limitar la voz 2.
>
> Página: `#/ui-catalog/score` (solo en desarrollo; código en `src/renderer/src/dev/score/`). Capturas: [dos voces](capturas/0003-s1-dos-voces.png) y [casos](capturas/0003-s1-casos.png).
>
> | Criterio | Resultado |
> |---|---|
> | 1. Dos voces, 8 compases, 2 sistemas | Bien. La ligadura que cruza de sistema son dos `StaveTie` con un solo extremo; el sistema que la recibe necesita unos 16 px tras la armadura para que se vea. |
> | 2. Colisiones | VexFlow aparta las segundas y mueve los silencios que chocan. Los ocultos se dibujan con `GhostNote`. |
> | 3. Tiempos (100 compases con dos voces por mano, 1.100 px, mediana) | Maquetar en frío ≈ 75–80 ms (objetivo < 300). Con los anchos en caché ≈ 1 ms. Redibujar un sistema ≈ 12–13 ms (objetivo < 16, **poco margen**; con el equipo ocupado llegó a 16). Dibujar los 22 sistemas ≈ 300 ms, así que la virtualización de D4 hace falta. |
> | 4. Clic | 244 notas probadas: 241 devuelven su id. Las otras 3 comparten cabeza con la voz 1 y devuelven la de esa voz. |
> | 5. Vista previa y franja HTML | Alineadas con la geometría del compás. |
> | 6. Tresillos con la voz 2 presente | Bien, con corchete solo si no hay barra. |
> | 7. Casos del `musicologo` | Bien, con los ajustes de abajo. |
>
> **Lo que VexFlow no hace y pone nuestro código:**
> - Altura de los silencios por voz, y fusión centrada de los idénticos (la voz 2 pasa a `GhostNote`).
> - Puntillo de la voz 2 en el espacio de abajo (`setDotShiftY` después de dar formato).
> - Puntillo de la voz 1 cuando la cabeza de la voz 2 se aparta: queda **tapado** si no se desplaza lo mismo que ella.
> - Grupos de barra, alteraciones visibles y dirección de las ligaduras.
> - Tempo por encima de lo que suba (plicas, tresillos). En la muestra es una distancia fija; el motor debe calcularla.
>
> **Para el motor real:**
> - **Fuentes y CSP:** la entrada normal de `vexflow` lleva las fuentes como `data:` y `font-src 'self'` las bloquea. Se usa `vexflow/core` con `Bravura.woff2` y `Academico.woff2` propios (`src/renderer/src/assets/fonts/`, licencia OFL al lado), cargados **antes** de medir. Al entrar en la app hay que añadirlas a los créditos.
> - **Colores:** hacen falta `setFillStyle`, `setStrokeStyle` y `setDefaultStyle` en el contexto; sin el último, plicas y líneas adicionales salen negras. No se debe dar un estilo distinto a cada voz: VexFlow deja de juntar las cabezas del unísono.
> - **Dependencia:** `vexflow` va en `devDependencies`, como el resto de librerías que solo usa el renderer.

> **En código (2026-12-25, SONA-11).** El motor está en `src/renderer/src/score/`: `buildMeasure` (compás → notas de VexFlow), `layout`, `ties`, `drawSystem`, `hitTest` y el componente `Score`. La página `#/ui-catalog/score` ya lo usa, con partituras del modelo real. Precisiones:
> - **Identidad:** `composeView` crea compases de vista nuevos en cada llamada, así que la caché va por el objeto `staves`, que sí se conserva. Un compás se vuelve a medir si cambia él, su contexto o el **anterior**, del que dependen sus alteraciones.
> - **Alto de cada sistema:** se calcula con una estimación holgada de plicas, cabezas, silencios y tresillos. Los pentagramas se separan si hace falta y el tempo queda por encima de todo.
> - **`IntersectionObserver`:** cada sistema tiene el suyo, con un margen igual a su propio alto.
> - **Borradores:** `composeView` ya pone el borrador en su sitio y `Score` pinta el fondo. La franja con marcas es de H-052.
> - **Tiempos** (100 compases, 1.100 px, mediana): maquetar en frío 86 ms, dibujar un sistema 14 ms (objetivo < 16, sigue con poco margen), dibujarlos todos 320 ms.
> - **Créditos:** la app empaquetada todavía no incluye las fuentes, porque ninguna pantalla usa `Score`. Se añaden a "Acerca de" con el espacio de trabajo (H-040).
> - **Tests:** en jsdom se prueba qué se dibuja (plicas, silencios, alteraciones, reparto), con medidas de texto simuladas. Dónde queda cada signo se mira en la página de muestra.

---

## Consecuencias

**Estimación orientativa de M2** (un desarrollador a tiempo completo; rangos amplios porque el editor es la parte con más incertidumbre del proyecto):

| Bloque (orden de `mvp.md`) | Semanas |
|---|---|
| Espacio de trabajo, documento, guardado y deshacer (ADR 0002) | 1,5 |
| Render: gran pentagrama, maquetación en sistemas, ligaduras, alteraciones, tresillos importados | 2–3,5 |
| Edición con ratón | 2–3 |
| **Dos voces** (render + edición + modelo) | **+1,5–2,5** |
| Reproducción (Tone.js), cursor, cascada y piano | 1–1,5 |
| Grabación con metrónomo, cuantización y borradores (ADR 0004) | 2–3 |
| Exportar MusicXML y MIDI (ADR 0005) | 1–1,5 |
| Importar MusicXML y MIDI (ADR 0005) | 1,5–2 |
| Grabación libre y Ajustar pulso, con "Seguir mi pulso" y dos anclas (ADR 0004) | 1,5–2,5 |
| **Total** | **≈15–21,5** |

**Positivas**
- Un solo motor de render para partitura normal, vista previa de borradores, grabación en directo y Ajustar pulso.
- La caché por identidad (Immer + `WeakMap`) hace barato el redibujado incremental sin lógica de invalidación manual.
- La cascada en Canvas se reutiliza para el vídeo de la F4.

**Negativas / costes**
- Maquetación, selección y edición son código propio y la parte más larga de M2.
- Las dos voces añaden un 10–15 % a M2 y casos límite en el dibujo.
- La vista previa puede reorganizar los sistemas (cambia el ancho de los compases del rango). La autora lo acepta; no se fija el ancho.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Casos de colisión entre voces mal resueltos por VexFlow | S1; ajuste manual de `xShift` en nuestro código si hace falta. |
| Rendimiento con arreglos largos | Caché por compás, render por sistema y virtualización. Medir en S1. |
| El invariante de voz complica la edición con ratón | Operaciones puras con tests de propiedades (ADR 0002). |

---

## Respuestas de la autora (2026-12-04)

1. **Vista previa que reorganiza los sistemas:** no le molesta. Se mantiene la opción A sin fijar anchos.

No quedan preguntas abiertas para la autora en esta ADR.

## Dependencias del `musicologo`

Resueltas en `docs/musica/notacion-mvp.md` (barras, plicas, silencios por voz, unísonos, colisiones, ligaduras) y `ortografia.md` (deletreo al cambiar de altura, con `spellingLocked` si la autora lo fija a mano). Esta ADR las adopta. Queda solo validar en S1 que VexFlow las dibuja como se especifican.
