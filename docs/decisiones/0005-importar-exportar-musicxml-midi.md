# 0005 — Importar y exportar MusicXML y MIDI
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación)

> Documento del agente `arquitecto`. Concreta la ADR 0001 (D3: "MusicXML/MIDI solo como formatos de intercambio, serializador propio") para H-023, H-024, H-060 y H-012.
> Versiones consultadas el 2026-12-04 (`npm view`, descargas semanales de npm): `fast-xml-parser` 5.12.1 (MIT, 113 M/semana, opción `preserveOrder` comprobada en el paquete), `fflate` 0.8.3 (MIT, 169 M/semana), `@tonejs/midi` 2.0.28 (MIT, 0,36 M/semana, sin versiones desde 2022; lee y **escribe** tempo, compás y armadura, comprobado en `dist/Encode.js`), `midi-file` 1.2.4 (MIT, 0,31 M/semana), `opensheetmusicdisplay` 3.0.0 (BSD-3), `musicxml-interfaces` 0.0.21 (**AGPL-3.0**, sin versiones desde 2022), `webmscore` 1.2.1 (GPL, sin versiones desde 2023).

---

## Contexto

Criterio de "hecho" de M2: **exportar a MusicXML, abrirlo en MuseScore y que se vea igual**; **importar un MusicXML exportado desde MuseScore y editarlo**. CA2 de H-060: se conservan pentagramas, **voces**, notas, duraciones, ligaduras, armadura, compás, tempo y ortografía. MIDI: notas, tiempos y tempo, con cada mano en su pista (H-060 CA3). Importar avisa de lo que se pierde (H-023 CA3).

`producto` pregunta además si **OSMD** aporta algo.

## Opciones consideradas

### 1. MusicXML

| | **A. Conversor propio sobre `fast-xml-parser` (+ `fflate` para `.mxl`)** | B. Librería de tipos MusicXML (`musicxml-interfaces`) | C. OSMD para leer | D. `webmscore` (el motor de MuseScore en WASM) |
|---|---|---|---|---|
| Qué hace | Parser/serializador XML genérico. Nuestro código traduce entre XML y `ScoreDocument` (ADR 0002). | Tipos y parser de MusicXML. | Visor: lee MusicXML a **su** modelo interno para dibujarlo. | Convierte entre formatos con el motor real de MuseScore. |
| Encaje | Total: solo traducimos lo que el modelo soporta, y sabemos exactamente qué se pierde. | **AGPL-3.0** y abandonada. | Su modelo no es el nuestro; habría que traducir dos veces. No escribe MusicXML. | **GPL**, abandonada (2023), WASM pesado. |
| Funciona en el proceso principal (Node) | Sí (puro JS). | Sí. | No (necesita DOM). | Sí, con WASM. |
| Coste | Exportar 1–1,5 semanas; importar 1,5–2 (con MIDI). | Similar, con licencia problemática. | Más alto. | Integración incierta. |

**Elegida: A.** La opción `preserveOrder` de `fast-xml-parser` es **imprescindible**: en MusicXML el orden de los elementos importa (`<backup>` y `<forward>` mueven el "cursor" de tiempo entre voces). `DOMParser` no existe en Node, por eso no se usa.

**Sobre OSMD:** no aporta al MVP. No edita, no escribe MusicXML y su modelo interno no es el nuestro. Podría servir en el futuro para una **vista previa** de un fichero antes de importarlo, pero el resumen de P2 ("qué se detectó y qué se pierde") lo da mejor nuestro propio importador. **Se descarta para el MVP.**

### 2. MIDI

| | **A. `@tonejs/midi`** | B. `midi-file` | C. Propio |
|---|---|---|---|
| Nivel | Alto: pistas, notas con `ticks` y `durationTicks`, tempos, compases y armaduras. Lee y escribe. | Bajo: eventos crudos. | — |
| Mantenimiento | Sin cambios desde 2022, pero el formato MIDI 1.0 no cambia y la librería es estable y muy usada. | Sin cambios desde 2023. | — |
| Encaje | Bueno para importar y exportar. | Necesitaría más código. | Innecesario. |

**Elegida: A** (ya prevista en la ADR 0001). Si algo fallara, `midi-file` es el reemplazo de bajo nivel.

## Decisión

### D1. Ubicación y flujo

- Conversores **puros** en `src/shared/formats/` (propiedad de `back`): `musicxml/export.ts`, `musicxml/import.ts`, `midi/export.ts`, `midi/import.ts`. Sin Node ni DOM: entran y salen `string`/`Uint8Array` y `ScoreDocument`.
- **Exportar** (P5): el renderer fuerza el guardado (ADR 0002, D5) y llama a `files.exportArrangement({ arrangementId, format, path })`. `back` carga el documento, **excluye los borradores** (H-060 CA4), serializa y escribe. El diálogo de guardado es `dialog.showSaveDialog` en `main`.
- **Importar** (P2): `files.pickImportFile()` → `files.analyzeImport(path) → { summary, warnings, preview }` → la autora asocia canción y nombre → `files.importArrangement(...)` crea el arreglo con `origin = 'imported'` y `imported_format`. Para MIDI, el reparto de manos y voces usa las funciones de `src/shared/music/` (ADR 0004), que también son puras.
- **H-012:** el primer `saveDocument` de un arreglo importado con cambios pone `origin = 'created'` (lo hace `back` al guardar si el renderer marca `dirtyByUser`).

### D2. Exportar MusicXML

- **MusicXML 4.0**, `score-partwise`, **una parte** "Piano" con `<staves>2</staves>`. Se escribe **`.musicxml`** (sin comprimir) por defecto (elegido por la autora); `.mxl` como opción en el diálogo de exportar.
- `divisions`: mínimo común múltiplo de los denominadores de duraciones del documento (con tresillos, múltiplo de 3).
- Por compás: pentagrama 1 voz 1 → `<backup>` → pentagrama 1 voz 2 → `<backup>` → pentagrama 2 voz 1 → `<backup>` → pentagrama 2 voz 2. **Numeración de voces 1, 2 (mano derecha) y 5, 6 (mano izquierda)**, la convención de MuseScore.
- Por nota: `<pitch>` con `step/alter/octave` del modelo (ortografía explícita), `<duration>`, `<type>`, `<dot/>`, `<chord/>` en notas de acorde, `<stem>` (`up` voz 1, `down` voz 2 cuando hay dos voces), `<staff>`, `<voice>`, `<tie>` + `<notations><tied>`, `<accidental>` cuando se dibuja alteración, `<beam>` con los grupos de `beamGroups` (ADR 0003) y `<time-modification>` + `<tuplet>` para tresillos importados.
- Silencios ocultos: `<note print-object="no"><rest/>`. Silencio de compás completo: `<rest measure="yes"/>`.
- Compás: `<attributes>` con `<key><fifths>/<mode>`, `<time>`, `<clef>` (en el primero y en los cambios); tempo con `<direction><metronome>` + `<sound tempo>`.
- Anacrusa: primer compás con `implicit="yes"`.
- Metadatos: `<work-title>` = título de la canción, `<creator type="composer">` = artista (si hay), `<movement-title>` = nombre del arreglo.

### D3. Importar MusicXML

- Acepta `.musicxml`, `.xml` y `.mxl` (ZIP: se lee `META-INF/container.xml` para encontrar el fichero raíz, con `fflate`).
- Se busca la parte de piano: la primera con 2 pentagramas; si no hay, las dos primeras partes con clave de sol y de fa; si no, la primera parte (aviso).
- Se recorre cada compás con un cursor de tiempo (`<backup>`, `<forward>`, `<chord/>`), se agrupan las notas por `(staff, voice)` y se **mapean las voces** de cada pentagrama a voz 1 y voz 2 por número de voz ascendente (con la convención de MuseScore: 1→voz 1 y 2→voz 2 en la mano derecha; 5→voz 1 y 6→voz 2 en la mano izquierda). Las voces 3 y 4 (o 7 y 8) **se fusionan** en la voz 2 si no se solapan; si se solapan, se descartan con aviso.
- Huecos dentro de una voz (por `<forward>`) se rellenan con silencios ocultos para mantener el invariante (ADR 0002).
- **Se conserva:** notas, acordes, silencios, puntillos, ligaduras de prolongación, ortografía, voces, armadura, compás, tempo, claves, anacrusa y **tresillos y grupos irregulares** (decisión de la autora: se conservan, se dibujan y se reexportan con `<time-modification>` y `<tuplet>`; en el MVP no se crean ni se cambia su duración, ADR 0003 D2; H-403 es F3).
- **Se pierde, con aviso agrupado (H-023 CA3):** dinámicas, articulaciones, ligaduras de expresión, pedal, letras, cifrado, adornos y notas de adorno, repeticiones y casillas (se "despliegan" solo si es trivial; si no, aviso), cambios de clave a mitad de compás, más de 2 voces solapadas, partes que no son de piano.

### D4. Exportar MIDI

- Formato 1, 480 ticks por negra, **dos pistas** ("Mano derecha", "Mano izquierda") en canales 1 y 2, programa 0 (piano).
- Pista de tempo con los cambios de tempo, compás y armadura del documento.
- Las notas se obtienen con `toPlaybackNotes` (del `musicologo`, ADR 0002): une las ligaduras en una sola nota y **funde los unísonos entre voces** de la misma mano (misma altura y ataque → una nota con la duración mayor). Velocidad: `note.velocity` o 80.
- Tiempos calculados con `ScoreTimeline` (ADR 0003).

### D5. Importar MIDI

- `.mid` y `.midi` con `@tonejs/midi`. Tempo, compás y armadura del fichero; si faltan, se piden (H-024 CA2) con los de la ficha por defecto.
- Si el fichero trae **dos pistas** (o dos canales) con notas, la de altura media mayor es la mano derecha (la autora puede invertirlo en el resumen). Si trae **una**, se usa `assignHands`; si trae **más de dos**, se juntan y se usa `assignHands` con aviso (`cuantizacion.md`, 11).
- Cuantización **en ticks** con la rejilla del fichero (ADR 0004, D6). Si menos del 95 % de los ataques caen a menos de PPQ/32 ticks de la rejilla de semicorcheas o de tresillo (umbral del `musicologo`), se avisa de que parece una grabación libre y se ofrece Ajustar pulso tras importar.
- Se crea una toma (`midi_takes.mode = 'import'`) con los eventos del fichero, para poder re-cuantizar después.

### D6. Pruebas de ida y vuelta

1. **Automáticas (Vitest, en cada cambio):** `import(export(doc)) ≡ doc` para un conjunto de documentos de prueba (comparación canónica, ignorando ids). Incluye dos voces en ambos pentagramas, ligaduras entre compases, anacrusa, cambios de tonalidad/compás/tempo, alteraciones dobles y silencios ocultos.
2. **Ficheros reales de MuseScore** (`tests/fixtures/musicxml/`): 4–6 partituras de piano exportadas desde MuseScore por la autora (comprometido por ella), incluido un cover con dos voces por mano y, si es posible, uno con tresillos. Se importan, se comprueba el resumen de pérdidas y se reexportan.
3. **Ida y vuelta con MuseScore** (manual al principio, después semiautomática): exportar desde Sona → abrir en MuseScore 4.x → comprobación visual con una lista (voces, plicas, ligaduras, barras, ortografía). Se puede automatizar con la línea de comandos de MuseScore (`MuseScore4.exe -o salida.musicxml entrada.musicxml`) para comparar la reexportación con la nuestra **[opción de línea de comandos sin verificar en MuseScore 4 para Windows; probar en el spike]**.

## Consecuencias

**Positivas**
- Sabemos exactamente qué se conserva y qué se pierde, y se lo decimos a la autora.
- Conversores puros y testeables, utilizables desde `main` y desde tests.
- Sin dependencias con licencias copyleft.

**Negativas / costes**
- MusicXML es amplio y lleno de variantes. El importador solo cubre lo que produce una partitura de piano típica (MuseScore, Finale/Dorico exportando piano). Ficheros raros darán avisos.
- `@tonejs/midi` no recibe cambios desde 2022 (riesgo bajo: formato estable).

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| MuseScore interpreta distinto plicas, barras o silencios de la voz 2 | Escribir siempre `<stem>`, `<beam>` y `print-object` explícitos; fixtures reales; prueba manual en el criterio de "hecho". |
| MusicXML de otros programas con estructuras inesperadas | Importador tolerante con avisos; fixtures de varios orígenes cuando aparezcan. |

## Respuestas de la autora (2026-12-04)

1. **Versión de MuseScore:** no la sabe. Se comprueba en MuseScore con **Ayuda → Acerca de…** (en inglés, *Help → About…*), o en *Configuración → Aplicaciones* de Windows. **Mientras tanto se asume MuseScore 4.x** (la versión actual). Si resultara ser 3.x, no cambia el formato (MuseScore 3.6 también lee y escribe MusicXML con la misma numeración de voces); solo cambia el nombre del ejecutable para la prueba semiautomática.
2. **Ficheros de prueba:** aportará 4–6 MusicXML.
3. **Formato de exportación por defecto:** `.musicxml`.
4. Los tresillos de un MusicXML importado se conservan aunque aún no se editen (respuesta dada al `musicologo`; D3).

No quedan preguntas que bloqueen la aceptación. Pendiente de forma no bloqueante: que la autora confirme la versión de MuseScore cuando entregue los ficheros.

## Dependencias del `musicologo`

- Resueltas en `notacion-mvp.md` (mapeo MusicXML, numeración de voces 1–2/5–6, barras) y `cuantizacion.md` 11 (importar MIDI, umbral de 95 %). Pendiente: confirmar la regla de fusión de voces 3–4 en la voz 2 al importar.
- **Ligaduras entre voces** que lleguen por MusicXML se pierden con aviso (`notacion-mvp.md` 4.4).
