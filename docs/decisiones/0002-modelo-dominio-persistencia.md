# 0002 — Modelo de dominio, persistencia y deshacer/rehacer
Estado: aceptada
Fecha: 2026-12-04 (propuesta y aceptación), 2026-12-08 (corrección: ruta de los stores en D6, SONA-49), 2026-12-10 (precisión: ficha de canción en D1, SONA-35), 2026-12-10 (precisión: corregir la ficha en D1, SONA-36), 2026-12-10 (precisión: la letra es editable en D1, SONA-37), 2026-12-22 (precisión: valores de la IA en D1, SONA-38), 2026-12-25 (precisión: el modelo en código, en D2, SONA-58)

> Documento del agente `arquitecto`. Concreta y amplía la ADR 0001 (D3 modelo de partitura y D7 persistencia) con lo que han cerrado `producto` y la autora en `docs/producto/` (canción con varios arreglos, tomas en crudo, borradores, procedencia de cada dato).
> Las ADRs 0003 (editor y render), 0004 (grabación y Ajustar pulso) y 0005 (importar/exportar) se apoyan en este modelo.
> Versiones consultadas el 2026-12-04 con `npm view`: `immer` 11.2.14 (MIT, 96 M descargas/semana), `zundo` 2.3.0 (MIT, 0,6 M/semana, última versión en 2024-11), `zustand` 5.1.0, `drizzle-orm` 0.45.4, `better-sqlite3` 13.2.0.

---

## Contexto

Requisitos que salen de `pantallas.md`, `mvp.md` e `historias.md`:

| Requisito | Historias | Qué exige al modelo |
|---|---|---|
| Una **canción** tiene una **ficha** compartida por **varios arreglos** | H-025, H-030 | Canción y arreglo son entidades distintas (1:N). La ficha cuelga de la canción. |
| Cada arreglo tiene **su** tonalidad, tempo y compás (por defecto, los de la ficha) | H-025 CA3 | Los valores musicales del arreglo viven en su partitura, no en la canción. |
| Cada dato de la ficha tiene **procedencia**, confianza, puede tener **varios valores** si las fuentes no coinciden, y puede estar **verificado** o **editado por mí** (no se sobrescribe al regenerar) | H-031, H-032 | Un dato de la ficha no es una columna: es una lista de valores candidatos con metadatos. |
| Cada **toma MIDI** se conserva **tal como se tocó** | H-043 CA5, principio 5 de `mvp.md` | Las tomas son inmutables y se guardan aparte de la partitura. Son la base de Ajustar pulso y de re-cuantizar. |
| **Borradores** sobre un rango de compases: varios por rango, persistentes, aceptar/descartar con deshacer | H-052 | El borrador vive junto a la partitura y sus operaciones entran en el mismo historial de deshacer. |
| **Dos voces por mano** | H-053 | La voz es un nivel explícito del modelo (ver también ADR 0003). |
| Cambiar tonalidad, compás o tempo **desde un compás** | H-048 CA5 | Los cambios se anclan a compases. No hay mapa de tempo libre (fuera del MVP). |
| Deshacer y rehacer **cualquier** cambio, incluidas grabaciones, importaciones y borradores | H-049 | Todas las mutaciones del documento pasan por un único punto. |
| Guardado automático y recuperación tras un cierre inesperado, **con tomas y borradores** | H-051 | Guardado frecuente y barato; las tomas se guardan **mientras** se graban. |
| Importada → arreglo al editarla | H-012 | Un campo de origen en el arreglo. |
| F2: tomas de audio con su MIDI, una "versión final" por arreglo | H-300, H-301 | Ficheros de audio en disco y metadatos en la BD (ADR 0007). |

La ADR 0001 ya fijó: **modelo propio en TypeScript como fuente de verdad**, duraciones racionales, partitura guardada como **JSON** en SQLite con número de versión del esquema, MusicXML/MIDI solo como formatos de intercambio. Aquí se decide cómo se concreta.

---

## Opciones consideradas

### 1. Forma del documento de partitura

| | **A. Documento JSON por arreglo, "compás primero"** | B. Tablas normalizadas (compás, voz, evento como filas) | C. Documento JSON "pentagrama primero" (`Score → Staff → Measure`, como en la ADR 0001) |
|---|---|---|---|
| Cómo | Una columna `document` (JSON) por arreglo. Lista de compases; cada compás contiene los dos pentagramas y cada pentagrama sus voces. | Cada nota es una fila con claves foráneas. | Igual que A, pero con dos listas paralelas de compases, una por pentagrama. |
| Edición en el renderer | El documento entero está en memoria (Zustand). Se edita con funciones puras. | Cada edición es una consulta SQL por IPC. Lento e incómodo para un editor. | Igual que A. |
| Rangos de compases (borradores, insertar/borrar compases, selección por rango) | **Natural**: un rango es un trozo de una lista. | Consultas con rango. | Hay que tocar dos listas a la vez y mantenerlas alineadas. |
| Render de gran pentagrama (VexFlow alinea los dos pentagramas por compás) | **Natural**: cada compás ya trae las dos manos. | — | Hay que emparejar índices. |
| Tamaño | Un arreglo de 4 min (≈100 compases, ≈3.000 eventos) ocupa del orden de 300–600 KB de JSON. Escribirlo entero cada pocos segundos en SQLite es trivial. | Pequeño por fila, muchas filas. | Igual que A. |
| Consultas ("arreglos en Re menor") | Se resuelven con columnas desnormalizadas en la tabla `arrangements` (tonalidad inicial, etc.). | SQL directo. | Igual que A. |

**Elegida: A.** Es la misma idea de la ADR 0001 (JSON del dominio), pero con el orden "compás primero", que encaja mejor con borradores por rango y con el gran pentagrama. Se modifica solo ese detalle de D3.

### 2. Representación de las duraciones dentro de una voz

| | **A. Secuencia explícita** (cada voz es una lista contigua de notas/acordes y silencios cuyas duraciones suman la longitud del compás) | B. Eventos con inicio y duración; los silencios se deducen al dibujar |
|---|---|---|
| Qué se guarda | Lo que se ve: valores notados (negra con puntillo, ligaduras, silencios). | Lo que se toca: inicio y duración racionales. |
| Ediciones manuales de silencios, ligaduras y ortografía | Se conservan tal cual. | Se pierden o hay que añadir anotaciones aparte. |
| MusicXML | Correspondencia casi 1:1 (MusicXML también es secuencial, con `<backup>` entre voces). | Hay que "notar" en cada exportación (resultado no determinista frente a cambios del algoritmo). |
| Cuantización | El cuantizador entrega su resultado y un paso de "notación" (del `musicologo`) lo convierte en secuencia. | Directo. |
| Invariante que mantener | La suma de duraciones de cada voz = longitud del compás. Las operaciones de edición lo garantizan (como MuseScore: alargar una nota consume lo que sigue; acortarla rellena con silencio). | Ninguno, pero el render es más complejo e inestable. |

**Elegida: A.** Lo que se guarda es lo que se dibuja y se exporta. Las posiciones (inicio de cada evento) se **calculan**, no se guardan.

### 3. Deshacer y rehacer

| | **A. Immer `produceWithPatches`** (parches e inversos) con un historial propio | B. `zundo` (middleware de Zustand que guarda instantáneas del estado) | C. Patrón *command* escrito a mano (cada operación con su `do`/`undo`) |
|---|---|---|---|
| Cómo | Cada mutación del documento se hace con una "receta" de Immer. Immer devuelve el documento nuevo **y** los parches que describen el cambio y cómo revertirlo. | Guarda el estado anterior entero (con *structural sharing*, cuesta poco). | Cada operación sabe deshacerse. |
| Agrupar (una grabación o aceptar un borrador = un solo paso) | Fácil: se juntan los parches de la transacción. | Hay que pausar/reanudar el seguimiento. | Fácil, pero cada operación es código extra. |
| Saber **qué** cambió (para redibujar solo los compases afectados, ADR 0003) | **Sí**: las rutas de los parches (`['measures', 12, …]`) dicen qué compases tocar. | No (hay que comparar). | Sí, si se programa. |
| Riesgo de errores | Bajo (Immer genera los inversos). | Bajo. | **Alto**: cada `undo` escrito a mano puede fallar. |
| Popularidad/empleabilidad | Immer: 96 M descargas/semana; la usa Redux Toolkit. Muy conocida. | Nicho (0,6 M/semana, sin versiones desde 2024-11). | Patrón clásico, sin librería. |

**Elegida: A.** Encaja mejor (los parches sirven también para el redibujado incremental) y es la más demandada. **Para la autora:** Immer permite escribir el cambio "como si mutaras" (`draft.measures[3].staves[0]…push(nota)`) y genera por debajo una copia inmutable; es lo mismo que usa Redux Toolkit.

### 4. Ajustar pulso de nuevo sin perder ediciones manuales

Se trata en detalle en la ADR 0004. Aquí solo afecta al modelo: **las tomas son inmutables** y cada borrador guarda los parámetros de cuantización con los que se generó. Re-cuantizar **nunca reescribe** compases: genera un borrador nuevo.

### 5. Procedencia de los datos de la ficha

| | **A. Tabla de valores candidatos** (`song_field_values`): una fila por valor y fuente, con procedencia, confianza, fecha y estado | B. Columnas en `songs` + columna JSON `provenance` | C. Un JSON por canción con todo |
|---|---|---|---|
| Varias fuentes con valores distintos (H-031 CA2) | Natural: varias filas, una marcada como elegida. | Difícil. | Posible, sin integridad. |
| Regenerar sin pisar lo "Editado por mí" (H-032 CA2) | Se reemplazan solo las filas de esa fuente; las de `user` no se tocan. | Hay que comparar a mano. | Ídem. |
| Consultas de la librería (filtrar por tonalidad original) | Con una vista o columnas desnormalizadas del valor elegido. | Directo. | Malo. |

**Elegida: A**, con los valores elegidos copiados en columnas de `songs` para listar y filtrar rápido.

---

## Decisión

### D1. Entidades y tablas (SQLite + Drizzle, en `src/main/db/`, propiedad de `back`)

Todos los identificadores son UUID generados con `crypto.randomUUID()` (texto). Fechas en ISO 8601 UTC (texto). Claves foráneas con `ON DELETE CASCADE` salvo que se indique. SQLite en modo **WAL**.

```
songs
  id               text pk
  kind             text  'cover' | 'original'
  title            text not null
  artist           text            -- null en composiciones
  album, year, duration_ms         -- opcionales
  mbid             text unique     -- MusicBrainz recording id (null en manuales/composiciones)
  title_norm, artist_norm  text    -- minúsculas y sin tildes, para buscar (H-011 CA2) y detectar duplicados (H-020 CA3)
  -- valores elegidos, desnormalizados desde song_field_values para la librería:
  key_tonic text, key_mode text, tempo_bpm real, time_beats int, time_beat_type int
  created_at, updated_at

song_field_values                  -- un valor candidato de un dato de la ficha
  id               text pk
  song_id          fk songs
  field            text  'key' | 'tempo' | 'timeSignature' | 'chords' | 'structure' | 'lyrics'
                         | 'context.about' | 'context.composition' | 'context.trivia'
  value            json            -- forma según el campo (tipos en src/shared/domain/songFacts.ts)
  provenance_kind  text  'source' | 'ai' | 'user'
  source_name      text            -- 'MusicBrainz' | 'GetSongBPM' | 'LRCLIB' | 'Wikipedia' | 'Claude' | null
  source_url       text            -- enlace al recurso (atribución)
  model            text            -- id del modelo si provenance_kind = 'ai'
  citations        json            -- [{url, title}] para textos con fuentes (H-035 CA2)
  confidence       real            -- 0..1 o null
  is_selected      int (bool)      -- exactamente uno por (song_id, field) cuando hay valores
  verified_at      text            -- "marcar como verificado" sin cambiar (H-032 CA3)
  fetched_at       text
  ai_usage_id      fk ai_usage null -- coste de generarlo (ADR 0006)

arrangements
  id               text pk
  song_id          fk songs
  name             text not null
  origin           text  'created' | 'imported'          -- pasa a 'created' en la primera edición (H-012)
  imported_format  text  'musicxml' | 'midi' | null      -- informativo
  document         json  not null                        -- ScoreDocument (D2)
  schema_version   int   not null                        -- = document.schemaVersion
  revision         int   not null default 0              -- +1 en cada guardado (control de concurrencia simple)
  -- desnormalizados desde el primer compás del documento, para la librería:
  key_tonic, key_mode, tempo_bpm, time_beats, time_beat_type
  pending_drafts   int   not null default 0              -- contador para la librería y la barra
  created_at, updated_at

midi_takes                         -- tomas MIDI del editor. INMUTABLES (append-only)
  id               text pk
  arrangement_id   fk arrangements
  number           int             -- "Toma 3": correlativo por arreglo, nunca se reutiliza
  mode             text  'metronome' | 'free' | 'import'
  recorded_at      text
  device_name      text
  events           json            -- RawMidiEvent[] (D3)
  duration_ms      real
  grid_hint        json            -- solo 'metronome': {tempo, timeSignature, firstDownbeatMs, startMeasureId, countInBars}
  latency_comp_ms  real            -- compensación aplicada (ADR 0004)
  last_quantization json           -- QuantizeParams de la última conversión (ADR 0004)
  complete         int (bool)      -- 0 mientras se graba (guardado por trozos), 1 al parar

api_cache                          -- caché de APIs externas (ADR 0001 D5)
  key text pk, provider text, response json, fetched_at text, expires_at text

ai_usage                           -- ver ADR 0006
settings                           -- clave/valor; la API key va cifrada con safeStorage asíncrono
audio_takes                        -- F2, ver ADR 0007
```

Notas:
- `arrangements` **no** guarda tonalidad/tempo/compás "propios" aparte del documento: la fuente de verdad es el primer compás del documento (y los cambios posteriores). Las columnas son una copia para listar. Al crear un arreglo, `back` construye un documento vacío con los valores elegidos de la ficha (H-025 CA3).
- Borrar una canción borra en cascada sus arreglos, tomas y (F2) tomas de audio. Los ficheros de audio los borra `back` explícitamente (ADR 0007).
- Migraciones del esquema SQL con `drizzle-kit` (generadas en desarrollo, aplicadas al arrancar). Migraciones del **documento** JSON con funciones puras en `src/shared/domain/migrations.ts` (`migrateDocument(doc): ScoreDocument`), aplicadas al cargar.

> **Precisión (2026-12-10, SONA-35): ficha de canción, consulta a las fuentes y valor elegido.** No cambia el modelo; añade columnas y fija las reglas de `song_field_values` que la opción 5 dejaba en "se reemplazan solo las filas de esa fuente". Código: `src/main/db/repositories/songSheet.ts` y `src/main/songs/sheetService.ts`.
>
> - **Columnas nuevas** (migración `0001_song_sources_fetch`):
>   - `songs.sources_fetched_at text null`: cuándo terminó la última consulta completa a las fuentes. `null` = nunca se completó una (la ficha la pide al abrirse; si Sona se cierra a mitad, sigue en `null` y se vuelve a pedir).
>   - `songs.sources_failures json null`: `SourceFailure[]` (`src/shared/domain/songSheet.ts`) de esa consulta.
>   - `song_field_values.user_selected_at text null`: cuándo **eligió la autora** ese valor (H-031 CA2). `null` si la elección es automática o el valor no está elegido. Al elegir, se pone en el valor elegido y se quita de los demás del dato. Se añade en la misma `0001` mientras no esté fusionada en `develop` (ADR 0013 D2); si ya lo está, en otra migración.
> - **`songs.updated_at`** = última edición de la ficha **por la autora** (elegir, editar, verificar). Consultar las fuentes o recalcular la elección automática **no** la cambia (se escribe el valor anterior a mano: Drizzle la pondría a ahora).
> - **Guardar lo que da una fuente** (una transacción por fuente, en cuanto responde):
>   1. Valor **idéntico** (JSON con las claves ordenadas) de la misma fuente y el mismo dato: no se duplica; se actualizan `source_url`, `citations`, `locale` y `fetched_at`, y se conservan su `id`, su elección y su verificación.
>   2. Valor **distinto** de la misma fuente y dato: se inserta y **sustituye** (borra) a los anteriores de esa fuente y dato, **salvo** los verificados (`verified_at`) y los elegidos por la autora (`user_selected_at`). Un valor elegido **automáticamente** sí se sustituye.
>   3. Nunca se tocan valores de otras fuentes, de la IA (`ai`) ni de la autora (`user`).
>   4. Una fuente que falla o que esta vez no da un dato **no borra** lo que dio antes (la ficha funciona sin conexión, H-030 CA3).
> - **Elección automática.** Tras cualquier cambio en los valores de un dato, si el dato no tiene un valor elegido por la autora, se elige el mejor por prioridad: 1) `user`, 2) verificado, 3) fuente externa, en el orden GetSongBPM, LRCLIB, Wikipedia, MusicBrainz, 4) IA; a igualdad, el de `fetched_at` más antiguo y luego el `id` (estable: un valor nuevo de igual rango no desplaza al actual). Si la autora ya eligió, nada cambia su elección salvo ella misma. Sigue habiendo **exactamente un** elegido por `(song_id, field)` con valores.
> - **Columnas copiadas en `songs`** (`key_*`, `tempo_bpm`, `time_*`): se reescriben cada vez que cambia el valor elegido de tonalidad, tempo o compás, sea la elección automática o de la autora.
> - **Cuándo se consulta:** `main` nunca por su cuenta. El renderer llama a `songs:fetchSheetFacts` al abrir la ficha de un cover con `sourceFetch.status === 'never'`, o cuando la autora pide volver a consultar (H-035 CA3). Las composiciones propias no se consultan.

> **Precisión (2026-12-10, SONA-36): corregir la ficha (H-032).** No cambia el modelo ni añade columnas; fija las reglas de los valores `user` y de la verificación. Código: `src/main/db/repositories/songSheet.ts` y `src/main/songs/sheetService.ts`. Canales: `songs:editFieldValue`, `songs:removeFieldEdit`, `songs:setFieldValueVerified` y `songs:updateHeader`; todos devuelven la ficha completa y, si cambia algo, emiten `songs:sheetChanged` (ADR 0008 D6). `songs:get` sale del contrato: la ficha se lee con `songs:getSheet`.
>
> - **Datos editables** (por ahora): `key`, `tempo`, `timeSignature`, `lyrics` (desde SONA-37) y `context.about`, con los mismos límites que al crear una composición. Acordes, estructura y el resto del contexto se añaden con sus historias, sin cambiar la forma del canal.
> - **Letra (SONA-37, H-034):** la entrada es `LyricsInput` (`src/shared/domain/songSheet.ts`), discriminada por `instrumental`:
>   - `{ instrumental: false, text }`: letra pegada en texto plano. Se normalizan los saltos de línea (CRLF y CR sueltos → LF), se recorta y debe quedar entre 1 y 50 000 caracteres (`LYRICS_TEXT_MAX_LENGTH`), sin caracteres de control salvo LF. Se guarda como `{ plain: text, synced: null, instrumental: false }`.
>   - `{ instrumental: true }`: "esta canción no tiene letra". Se guarda como `{ plain: null, synced: null, instrumental: true }`, igual que un instrumental de LRCLIB.
>   - Siempre con `locale: null`, como la de LRCLIB: la letra no es un texto de la interfaz ni se traduce nunca (ADR 0012 D9-D10). Su idioma, si hace falta para `lang`, no se deduce del de la interfaz.
>   - Mismas reglas que el resto: un solo valor `user`, quitar la edición, la elección y las fuentes no tocan el valor `user`. La letra de LRCLIB (también la sincronizada) se conserva como alternativa.
>   - La letra queda en la BD y en las copias de seguridad locales (D6); **no hay ningún canal que la exporte ni la comparta** (H-034 CA2). Una función futura que lo haga debe revisarlo en su ADR, como la licencia del contexto (abajo).
> - **Editar** (`songs:editFieldValue`): la autora tiene **un solo valor `user` por dato**. Si ya existe (también el que se guardó al crear una composición), se reescribe su contenido; si no, se crea. Queda elegido con `user_selected_at`. Los valores de las fuentes y de la IA se conservan como alternativas, y consultar las fuentes o regenerar con IA **nunca** toca un valor `user` (regla 3 de la precisión anterior; H-032 CA2). `fetched_at` de un valor `user` = cuándo lo escribió. Guardar exactamente lo mismo no cambia nada (ni `updated_at` ni evento).
> - **Quitar la edición** (`songs:removeFieldEdit`): borra el valor `user` del dato y se recalcula la elección automática. Si la autora había elegido otro valor, se respeta. Si no queda ningún valor, el dato queda vacío y sus columnas copiadas en `songs` pasan a `null` (los arreglos no cambian: su tonalidad, tempo y compás viven en su documento, D1).
> - **Verificar** (`songs:setFieldValueVerified`): pone o quita `verified_at` **sin cambiar el valor** (H-032 CA3) y **sin elegirlo**: solo se recalcula la elección automática, en la que lo verificado va antes que las fuentes, salvo que la autora haya elegido otro valor. Por eso verificar una alternativa puede hacerla la elegida, y quitar la verificación puede devolver la elección a la fuente prioritaria. Un valor `user` no se verifica (ya es lo que manda): pedirlo es un bug de la interfaz y responde `INVALID_INPUT` en `valueId`, como `validateDocument` en la ADR 0008 (D3).
> - **Cabecera** (`songs:updateHeader`): reemplazo completo de título, artista, álbum y año (lo que no cambia se envía como está), sin procedencia, como al crear. Recalcula `title_norm` y `artist_norm`. **No cambian** `kind`, `mbid` ni `duration_ms`. Un cover sin artista o una composición con artista → `INVALID_INPUT` en `artist`. Corregir la cabecera **no** borra los datos ya consultados ni reinicia `sources_fetched_at`: si cambian el título o el artista de un cover, la interfaz ofrece "Volver a consultar" (H-035 CA3), y es la autora quien decide.
> - **`songs.updated_at`**: también cambia al editar, quitar la edición, verificar o desverificar y corregir la cabecera (son ediciones de la autora).
> - **Idioma del texto de la autora:** el contexto (no la letra, `locale: null`, ver arriba) que escribe se guarda con el `locale` efectivo de la interfaz en ese momento, leído en `main` (ADR 0012 D2). Es una suposición razonable, no una traducción (ADR 0012 D10: lo que escribe la autora nunca se traduce). Sirve para el atributo `lang` del texto (WCAG 2.2, criterio 3.1.2). La interfaz **no** muestra "Generado en…" ni "Regenerar" en un valor `user`: eso es solo para la IA y las fuentes (ADR 0012 D9).
> - **Licencia de un texto reescrito:** si la autora reescribe un contexto de Wikipedia, su versión se guarda **sin** licencia ni atribución (`license`, `licenseUrl`, `articleTitle` y `description` a `null`), y el original de Wikipedia, con su atribución CC BY-SA, queda como alternativa mientras la fuente lo siga dando. Es correcto para el uso de Sona: las condiciones de CC BY-SA 4.0 (atribución y *ShareAlike*, sección 3) solo se aplican al **compartir** el material o una adaptación con el público, y la ficha es de uso personal (ADR 0001, contexto y D5). Sona no puede saber si un texto de la autora es suyo o una adaptación, así que **si algún día se exporta o se comparte la ficha** (hoy no hay ninguna historia que lo haga; el PDF de la F3 es solo de la partitura), esa función debe citar las fuentes del contexto o pedir a la autora que lo confirme, y se revisa en su ADR.

> **Precisión (2026-12-22, SONA-38): valores de la IA.** Sin migración. `chords`, `context.composition` y `context.trivia` entran en la ficha y son editables y verificables como los demás. `saveAiValues` aplica las reglas de guardar una fuente con la IA como un solo origen, sea cual sea el modelo: regenerar sustituye el valor anterior de la IA de ese dato, salvo el verificado o el elegido por la autora, y nunca toca los de las fuentes ni los `user`. La prioridad automática no cambia. `locale` se rellena en los textos y es `null` en los acordes y los datos básicos.

### D2. El documento de partitura (`src/shared/domain/score.ts`, propiedad compartida, revisión del `musicologo`)

```ts
export type Id = string;

/** Valor notado. La duración racional se calcula con durationToFraction(). */
export interface NoteValue {
  base: 1 | 2 | 4 | 8 | 16 | 32 | 64;     // redonda=1, blanca=2, negra=4…
  dots: 0 | 1 | 2;
  tuplet?: { actual: number; normal: number }; // p. ej. 3:2. El MVP lo conserva al importar y lo dibuja; no lo crea (ADR 0005)
}

export interface Spelling {
  step: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';  // ortografía explícita (H-047 CA4)
  alter: -2 | -1 | 0 | 1 | 2;
  octave: number;                                  // octava científica: do4 = MIDI 60
}

export interface Note {
  id: Id;
  midi: number;              // 0..127 (21..108 en piano)
  spelling: Spelling;        // se guarda (no solo se calcula): MusicXML la necesita y la autora puede fijarla
  spellingLocked?: boolean;  // true si la autora la cambió a mano: spellPitch no la toca (ortografia.md, regla 0)
  tieToNext?: boolean;       // ligadura POR NOTA con la nota de igual altura del siguiente evento de la misma voz (aunque esté en el compás siguiente)
  velocity?: number;         // 1..127, de la toma; se usa al reproducir y al exportar MIDI
  accidentalDisplay?: 'auto' | 'force' | 'cautionary' | 'hide'; // por defecto 'auto' (accidentalsToDisplay)
  source?: { takeId: Id; index: number }; // opcional: mensaje de la toma que la generó (resaltar en el piano roll)
}

export interface ChordEvent { kind: 'chord'; id: Id; value: NoteValue; notes: Note[]; arpeggiated?: boolean } // 1 nota = nota simple
export interface RestEvent  { kind: 'rest';  id: Id; value: NoteValue; hidden?: boolean } // hidden: print-object="no"
export type VoiceEvent = ChordEvent | RestEvent;

/** Invariante: la suma de las duraciones de events = longitud del compás. */
export interface Voice { events: VoiceEvent[] }

export interface StaffMeasure {
  clef?: 'treble' | 'bass';          // solo si cambia en este compás
  voices: [Voice] | [Voice, Voice];  // voz 1 (plicas arriba) y, opcional, voz 2 (plicas abajo)
}

export interface Fraction { n: number; d: number }  // en redondas, normalizada (negra = 1/4)

/** Tónica con su ortografía ('C', 'Eb', 'F#'…) y modo. El número de alteraciones se DERIVA (keyFifths()). */
export interface KeySignature  { tonic: string; mode: 'major' | 'minor' }
export interface TimeSignature {
  beats: number; beatType: 1 | 2 | 4 | 8 | 16;
  grouping?: number[];               // compases irregulares: 5/4 = [3, 2], 7/8 = [2, 2, 3]
}
export interface Tempo         { bpm: number; beatUnit: NoteValue }        // negra = 90; en 6/8, negra con puntillo

/** Compás, armadura, tempo y anacrusa son de la PARTITURA (comunes a los dos pentagramas). */
export interface Measure {
  id: Id;                            // estable: los borradores se anclan a él
  key?: KeySignature;                // presentes en el compás 0 y donde haya cambio
  time?: TimeSignature;
  tempo?: Tempo;
  pickup?: Fraction;                 // anacrusa: solo el compás 0; su longitud real (p. ej. 1/8). Compás incompleto
  staves: [StaffMeasure, StaffMeasure]; // 0 = mano derecha (clave de sol), 1 = mano izquierda (clave de fa)
}

export interface Draft {
  id: Id;
  takeId: Id;                        // la toma de la que sale (midi_takes.id)
  label: string;                     // "Toma 3"
  anchorMeasureId: Id;               // primer compás del rango
  measureCount: number;              // longitud del rango
  content: Array<Pick<Measure, 'staves'>>; // contenido propuesto, misma forma que los compases
  quantization: QuantizeParams;      // con qué parámetros se generó (ADR 0004)
  createdAt: string;
}

export interface ScoreDocument {
  schemaVersion: 1;
  measures: Measure[];
  drafts: Draft[];                   // solo borradores pendientes
}
```

Reglas del modelo:
1. **Se guarda la figura** (`NoteValue`: `base`, `dots`, `tuplet` opcional) y la **duración racional se deriva** (`durationOf(value): Fraction`). Toda la aritmética de posiciones y duraciones usa **fracciones exactas** en redondas (`src/shared/domain/fraction.ts`; numerador y denominador enteros). Nunca coma flotante: 1/12 + 1/12 + 1/12 = 1/4 exacto.
2. **Atributos de compás globales:** compás, armadura, tempo y anacrusa están en `Measure`, no en el pentagrama; los dos pentagramas tienen siempre el mismo número de compases (por construcción). Valores heredados: los del último compás anterior que los define (`resolveMeasureContext(doc, index)`).
3. **Anacrusa = compás incompleto:** solo el compás 0 puede llevar `pickup`; su longitud es `pickup` en lugar de la del compás.
4. **Invariante de voz:** la voz 1 siempre existe; la voz 2 solo en los compases que la usan; cada voz presente **llena el compás exacto** (notas + silencios explícitos). `normalizeVoice` (del `musicologo`) rellena huecos, fusiona silencios y elimina una voz 2 que solo tiene silencios; se ejecuta tras cada operación. `validateDocument()` lo comprueba en tests y, en desarrollo, tras cada `commit`.
5. **Ligaduras por nota**, solo entre notas de la **misma voz y pentagrama** y la misma altura (en este compás o en el primer evento del siguiente). Si la nota destino no existe, la ligadura se elimina al normalizar. Ligaduras entre voces: fuera del MVP.
6. **Unísono entre voces:** la nota existe en las dos voces (dos `Note`). La reproducción y la exportación MIDI la funden con `toPlaybackNotes`.
7. **Ids estables** en compases, eventos y notas: la selección, los borradores, el redibujado incremental y (F3) las sugerencias de IA se basan en ellos.
8. **Campos futuros:** se incluyen ya los opcionales baratos que el cuantizador o el importador producen (`tuplet`, `arpeggiated`, `accidentalDisplay`, `source`). **No** se añaden todavía `graceNotes`, `articulations`, pedal, cifrado ni dinámicas: se añadirán con su fase mediante `schemaVersion` y una migración pura (es barato), cuando su forma esté diseñada.

> **Precisión (2026-12-25, SONA-58): el modelo en código.** Está en `src/shared/domain/`: `score.ts` (tipos, `durationOf`, contexto heredado), `fraction.ts`, `take.ts`, `quantization.ts` (`QuantizeParams`), `createScore.ts` (partitura vacía), `scoreSchema.ts` (forma al guardar y leer) y `validateDocument.ts` (reglas musicales). Respecto a lo de arriba:
> - `NoteValue.tuplet` lleva además `group`, el identificador del grupo que pedía el `musicologo` (`docs/musica/modelo-dominio.md`, 2). Sin él no se distingue un grupo de dos seguidos. Se comprueba que cada grupo está completo y sin partir. No se admiten grupos dentro de grupos.
> - `validateDocument` devuelve la lista de lo que no se cumple, no lanza. También comprueba que el nombre de cada nota corresponde a su altura, que la agrupación suma los tiempos del compás y que no hay ids repetidos.
> - De un borrador **no** se comprueba si llena sus compases, porque el compás de la partitura puede cambiar después de grabarlo: se resuelve al aceptarlo. Su última nota puede quedar ligada con lo que venga detrás.
> - `parseScoreDocument` lee un documento guardado: rechaza campos desconocidos (al volver a guardar se perderían) y no toca los de una versión más nueva de Sona. Las migraciones irán ahí.
> - La unidad de pulso del tempo sale de `beatUnitOf`, la misma función que usa la ficha: así "90" significa lo mismo en la ficha y en la partitura.

> **Precisión (2026-12-25, SONA-27): crear y duplicar arreglos.** Sin migración. Código: `src/main/db/repositories/arrangements.ts`, canales `arrangements:*`.
> - Un arreglo nace con 16 compases en silencio (`NEW_ARRANGEMENT_MEASURES`) y los datos que elige la autora, que empiezan siendo los de la ficha. Cambiar después la ficha no cambia el arreglo, ni al revés.
> - Un arreglo solo se escribe en mayor o menor. Si la ficha está en otro modo, la interfaz propone el que comparte su tercera, con la misma tónica (re dórico → re menor).
> - Duplicar copia la partitura, sus borradores y sus tomas. Las tomas de la copia tienen id propio y sus `takeId` apuntan a ellas: borrar el original no afecta a la copia. `revision` vuelve a 0.
> - Los nombres por defecto ("Arreglo 1", "Sencillo (copia)") los pone la interfaz en su idioma (ADR 0012). `main` no comprueba que no se repitan.

### D3. Tomas en crudo (`src/shared/domain/take.ts`)

```ts
/**
 * Un mensaje MIDI tal como llegó. t = ms desde el inicio de la toma (reloj performance.now, ADR 0004).
 * Se guardan los bytes del mensaje (estado incluido, que lleva el tipo y el canal): note on/off
 * (incluido note on con velocidad 0), CC64 y cualquier otro CC, pitch bend, program change…
 * Se descartan Active Sensing (0xFE), reloj (0xF8) y SysEx.
 */
export type RawMidiEvent = [t: number, status: number, data1: number, data2?: number];
```

- Tuplas en vez de objetos. Tamaño: 8 compases densos ≈ 1–3 k mensajes ≈ 30–100 KB de JSON; una canción entera tocada (10–20 k mensajes) ≈ 0,4–0,8 MB. Aceptable en SQLite. Si alguna vez molestara, se puede pasar a SMF binario en un BLOB sin cambiar la interfaz.
- Se guarda **todo** lo que llega del piano, incluido el pedal (sirve para la cascada, para el vídeo de la F4 y para la notación de pedal de la F3). Las tomas MIDI de las tomas de audio de la F2 (ADR 0007) usan **el mismo formato**.
- Cada toma guarda también los **últimos parámetros de cuantización** con los que se convirtió (`midi_takes.last_quantization`), además de los que lleva cada borrador, para poder repetir la conversión y explicar el resultado.
- Durante la grabación, el renderer envía trozos a `back` cada ~2 s (`takes.append`) con `complete = 0`. Así un cierre inesperado conserva lo tocado (H-051 CA2). Al parar, `takes.complete`.
- Las tomas no se borran al descartar un borrador ni al deshacer: son el registro de lo tocado. Borrar tomas antiguas a mano, el historial de descartados o la limpieza automática son **F3** (confirmado por la autora).

### D4. Estado en el renderer y punto único de mutación

- El `ScoreDocument` del arreglo abierto vive en un *store* de Zustand (`documentStore`) en el renderer. **Toda** mutación pasa por:

```ts
commit(label: string, recipe: (draft: ScoreDocument) => void): void
// internamente: const [next, patches, inverse] = produceWithPatches(doc, recipe)
```

- Las operaciones de edición son **funciones puras** en `src/shared/domain/ops/` (por ejemplo, `setPitch`, `setNoteValue`, `moveToVoice`, `insertMeasures`, `acceptDraft`, `discardDraft`). Se pueden probar sin React. `commit` solo las envuelve.
- Transacciones: `beginTransaction(label)` / `endTransaction()` para agrupar varias operaciones en un solo paso de deshacer (por ejemplo, importar o confirmar una grabación).
- **Historial** en memoria: pila de `{label, patches, inversePatches}`, límite de **200 pasos**. Rehacer se vacía al hacer un cambio nuevo. El historial **no** se guarda entre sesiones (confirmado por la autora; lo que sí se guarda es el estado, H-051). Cursor, selección y modo **no** entran en el historial.
- Aceptar un borrador = una operación (`acceptDraft`) que sustituye el contenido de los compases del rango y quita el borrador de `drafts`. Descartar = quitarlo de `drafts`. Al deshacer, los parches inversos devuelven el contenido y el borrador. Como las tomas son inmutables, nada se pierde.
- **Borrador huérfano:** si se borra el compás ancla, el borrador queda pendiente con la marca "sin posición" en la lista de borradores y solo se puede descartar (o volver con deshacer).

> **Precisión (2026-12-26, SONA-62).** Código: `stores/documentStore.ts` y `workspace/HistoryButtons.tsx`.
>
> - `label` es una clave (`EditLabel`), no un texto: se traduce al anunciar qué se ha deshecho. Cada edición nueva añade la suya a `edits`, en el catálogo `workspace`.
> - Los cambios que se hacen a la vez van en un solo `commit`. Las transacciones son para los que se reparten en el tiempo, como arrastrar una nota.
> - Deshacer con una transacción abierta la cierra y la deshace entera.
> - Deshacer y rehacer cambian la partitura, así que también se guardan solos.

### D5. Guardado automático (H-051)

- Tras cada `commit`, el renderer programa un guardado con *debounce* de **1 s**, y fuerza el guardado al cambiar de modo, al perder el foco la ventana, al cerrar el arreglo y en `beforeunload`.
- IPC: `arrangements.saveDocument({ id, document, baseRevision }) → { revision }`. `back` valida el documento (esquema con `zod` u otra librería que se acuerde en la ADR del contrato IPC; hasta entonces, `validateDocument`), actualiza las columnas desnormalizadas (`key_*`, `pending_drafts`, `origin`) y escribe en una transacción. Si `baseRevision` no coincide (no debería pasar con una sola ventana), responde error y el renderer recarga.
- **Precisión (2026-12-25, SONA-60):** `arrangements:get({ id })` devuelve el arreglo, su canción, la `revision` y el documento ya comprobado. Si lo guardó una versión más nueva responde `SCORE_NEWER_VERSION`, y si no cumple el esquema, `SCORE_UNREADABLE`; en los dos casos no lo toca.
- Indicador "Guardando…/Guardado" a partir de la respuesta.

> **Precisión (2026-12-25, SONA-61).** Código: `stores/documentStore.ts` y `workspace/SaveGuard.tsx`. Immer va en `devDependencies`: solo la usa el renderer.
>
> - `commit(recipe)` aplica la receta con `produce`. Desde SONA-62 usa `produceWithPatches` y recibe también la etiqueta (D4).
> - Los guardados van de uno en uno. Lo que cambie mientras se escribe se guarda a continuación, con la revisión nueva.
> - Al salir del arreglo se guarda antes de cambiar de pantalla. Al cerrar la ventana, `beforeunload` cancela el cierre, guarda y la cierra. Si el guardado falla, la ventana se queda abierta con el aviso, y cerrarla otra vez sí la cierra.
> - Con `CONFLICT` no se recarga solo, para no perder lo que está en pantalla: la autora decide si abre la versión guardada.
> - `main` comprueba el esquema, no las reglas musicales: rechazar un guardado por ellas perdería trabajo.

- Las tomas se guardan por su cuenta (D3), sin esperar al documento.

### D6. Reparto de propiedad del código

| Carpeta | Contenido | Propietario |
|---|---|---|
| `src/shared/domain/` | Tipos del dominio, fracciones, `validateDocument`, migraciones del documento, operaciones puras | **Compartido**; cambios coordinados entre `front` y `back`. Revisión musical del `musicologo`. |
| `src/shared/music/` | Funciones puras y deterministas del `musicologo` (`docs/musica/`): `toNotatedDurations`, `normalizeVoice`, `spellPitch`, `accidentalsToDisplay`, `beamGroups`, `quantizeTake`, `assignHands`, `separateVoices`, `toPlaybackNotes`. Las usan el editor, la grabación, la importación (desde `main`) y la exportación MIDI. Se ejecutan en el hilo principal del renderer; solo se moverían a un *worker* si superan el presupuesto de la ADR 0004 (D3). | `front` (implementa); `back` las consume en import/export |
| `src/shared/formats/` | MusicXML y MIDI (ADR 0005) | `back` |
| `src/main/db/` | Esquema Drizzle, migraciones, repositorios | `back` |
| `src/renderer/src/stores/` | `documentStore` (Immer + historial), stores de UI | `front` |

> **Corrección (2026-12-08, SONA-49).** La ruta decía `src/renderer/stores/`; la buena es `src/renderer/src/stores/` (la raíz del código del renderer con electron-vite es `src/renderer/src/`). Convenciones de los *stores* en la ADR 0015 (D4).

---

## Consecuencias

**Positivas**
- Un único documento por arreglo, en memoria en el renderer: la edición es rápida y testeable con funciones puras.
- Borradores, grabaciones, importaciones y ediciones comparten el mismo deshacer/rehacer.
- Las tomas en crudo inmutables permiten re-cuantizar y Ajustar pulso cuantas veces se quiera sin perder nada.
- La procedencia por valor cubre las fuentes en conflicto, la verificación y "Editado por mí" sin casos especiales.

**Negativas / costes**
- El invariante de voz obliga a que cada operación de edición reajuste silencios. Es código delicado: necesita tests exhaustivos (propiedad: `validateDocument` siempre pasa tras cualquier operación).
- El JSON del documento no se puede consultar con SQL; lo que la librería necesita se desnormaliza en columnas al guardar.
- El historial de deshacer se pierde al cerrar el arreglo (decisión consciente; se puede persistir más adelante, porque los parches de Immer son JSON).

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Documentos grandes (arreglos largos) y guardado cada segundo | 300–600 KB por guardado en SQLite WAL es del orden de milisegundos. Si molestara, se guarda en un *worker* del proceso principal o se comprime. |
| Cambios del esquema del documento en fases posteriores | `schemaVersion` + migraciones puras con tests desde la versión 1. |
| Errores en operaciones que rompen el invariante | Tests de propiedades (por ejemplo con `fast-check`, a decidir por `front`) y `validateDocument` en desarrollo. |

---

## Respuestas de la autora (2026-12-04)

1. **Historial de deshacer:** se reinicia al cerrar el arreglo (como propone D4). Lo guardado se conserva siempre.
2. **Tomas antiguas:** no se borran en el MVP; la limpieza pasa a la F3.

No quedan preguntas abiertas para la autora en esta ADR.

## Revisión del `musicologo` (`docs/musica/modelo-dominio.md`) incorporada

| Petición | Resolución |
|---|---|
| 1. Atributos de compás globales | **Aceptada** (ya era el diseño "compás primero"). |
| 2. Guardar la figura y derivar la duración; fracciones exactas; `tuplet` desde el MVP | **Aceptada.** |
| 3. Voz 1 siempre, voz 2 opcional, cada voz llena el compás, `normalizeVoice` tras cada edición | **Aceptada** (regla 4). |
| 4. Ligaduras por nota | **Aceptada** (ya lo era), con la validación de destino. |
| 5. `midi` + ortografía guardada + `spellingLocked`, `velocity`, ids estables | **Aceptada.** `forceAccidental` se sustituye por `accidentalDisplay`. |
| 5. Campos futuros (`graceNotes`, `arpeggiated`, `articulations`, `accidentalDisplay`) | **Parcial:** `arpeggiated` y `accidentalDisplay` sí (los produce el cuantizador o el importador). `graceNotes` y `articulations` **no** todavía: su forma no está diseñada y la migración con `schemaVersion` es barata. |
| 6. Tonalidad como tónica + modo; tempo con unidad de pulso; agrupación de compases irregulares | **Aceptada.** |
| 6. Anacrusa como compás incompleto | **Aceptada** (`pickup: Fraction`). |
| 6. Pedal, cifrado, dinámicas como elementos fuera de la voz | De acuerdo en la forma; se modelan en su fase (F3). |
| 7. Toma con todos los mensajes (CC64, canal) y parámetros de cuantización | **Aceptada** (D3). Mismo formato para el MIDI de las tomas de audio (F2). |
| 7. Borrador con la misma estructura que la partitura; re-cuantizar = borrador nuevo | **Aceptada** (ya lo era; ADR 0004, D5). |
| 7. `sourceRef` por nota | **Aceptada como opcional** (`Note.source`). |
| Dónde viven las funciones puras | `src/shared/music/` (D6). |

## Dependencias del `musicologo`

- Algoritmos de `normalizeVoice`, `spellPitch`, `toPlaybackNotes` y el resto de funciones de D6 (ya especificados en `docs/musica/`).
