# Ficha de canción: datos musicales útiles para arreglar

> Agente `musicologo`. Fase M1 (estructura deseable en M1, si no F3). Responde a la pregunta 6 de `producto` (H-030 a H-036, H-041).

## 1. Qué datos sirven de verdad (por prioridad)

| Prioridad | Dato | Por qué le sirve a una arreglista | Fuente |
|---|---|---|---|
| Imprescindible | **Tonalidad original** (tónica + modo) | Punto de partida; decide si transportar | GetSongBPM, LLM; verificar tocando |
| Imprescindible | **Tempo** y **sensación** (recta, swing/shuffle, 12/8) | Patrón de acompañamiento | GetSongBPM (tempo); LLM (sensación) |
| Imprescindible | **Compás** | | GetSongBPM, LLM |
| Imprescindible | **Estructura con acordes por sección** | Es el "mapa" del arreglo | LLM + letra sincronizada (sección 4) |
| Importante | **Modulaciones** (por ejemplo, último estribillo un tono arriba) | Cambian armadura y digitación | LLM |
| Importante | **Grados** (I–V–vi–IV) | Ver la función, transportar mentalmente, rearmonizar | **Calculado con Tonal**, no se pide al LLM |
| Importante (validado por la autora) | **Ámbito de la melodía** (nota más grave y más aguda) | Saber si cabe cómoda en la MD en la tonalidad elegida | LLM (aproximado) o la autora; en M2, de lo tocado (sección 6) |
| Útil | **Ganchos** (riff de la intro, motivo que identifica la canción) | Lo que no puede faltar en el cover | LLM (descripción en texto) |
| Útil | **Acordes característicos** (préstamos ♭VII, iv menor, dominantes secundarias) | Lo que da el color de la canción | Calculado a partir de los grados |
| Útil | **Qué hace el piano o el instrumento armónico en el original** | Inspiración para el acompañamiento | LLM (por verificar) |

Distinciones que la ficha debe hacer explícitas:
- **Tonalidad original frente a tonalidad del arreglo.** La ficha guarda la original; cada arreglo, la suya (`pantallas.md`, "Arreglo"). Los acordes se ven **transportados a la tonalidad del arreglo** (validado por la autora; reglas en la sección 6).
- **Afinación del original.** Muchas grabaciones de rock suenan medio tono abajo (guitarras en mi♭). La tonalidad que suena es la que vale para el piano; si las fuentes dan las dos (mi y mi♭), mostrar ambas con la nota "suena medio tono abajo".
- **Cejilla.** Los acordes de guitarra con cejilla no son los que suenan. Al LLM se le pide siempre **acordes en sonido real** (ver sección 5).
- **Tempo doble o mitad.** GetSongBPM puede dar 140 donde se siente 70. Mostrar el valor con la alternativa ("70 / 140") si el LLM o la autora lo indican.
- **Si GetSongBPM no los tiene** (2026-12-24, SONA-52): en un cover de la búsqueda, la autora puede pedir a la IA la tonalidad, el tempo y el compás que falten. Los busca en internet para esa grabación concreta, en sonido real, y corrige el tempo si una web da el doble o la mitad. Se guardan como «IA, por verificar», con sus fuentes si las hay. Lo que no encuentra se queda vacío.

## 2. Formato de la tonalidad

```json
{ "tonic": "Eb", "mode": "major" }
```
- `mode`: `major` | `minor` (MVP). Modos (`dorian`, `mixolydian`…) como valor permitido para la ficha (texto informativo), aunque la armadura se derive de mayor o menor.
- Presentación: "Mi♭ mayor (E♭)", "Do♯ menor (C#m)".
- **Escritura de las fuentes:** GetSongBPM da las tónicas con sostenidos ("A♯" para si♭ mayor). Al leerlas se elige la enarmónica con menos alteraciones en la armadura (la♯ mayor → si♭ mayor, sol♯ mayor → la♭ mayor). Si empatan (fa♯/sol♭ mayor, re♯/mi♭ menor), se respeta la fuente (SONA-34).

## 3. Formato de acordes y estructura

### 3.1 Modelo de datos
```json
{
  "sections": [
    {
      "id": "s1",
      "type": "intro",              // intro | verse | prechorus | chorus | postchorus | bridge | interlude | solo | breakdown | outro | other
      "label": "Intro",             // texto libre que se muestra ("Estrofa 2", "Estribillo final")
      "occurrence": 1,
      "bars": 4,                    // null si no se conoce
      "key": null,                  // solo si difiere de la tonalidad de la canción
      "progression": "| Am . . . | F . . . | C . . . | G . . . |",
      "repeatOf": null,             // id de otra sección con los mismos acordes
      "notes": "Piano solo, arpegiado",
      "provenance": "ai_unverified" // source | ai_unverified | edited | verified
    }
  ]
}
```

### 3.2 Gramática de la progresión (texto, para mostrar, editar y hablar con el LLM)
- `|` separa compases. Dentro de un compás, los símbolos separados por espacios.
- Cada símbolo o `.` ocupa **un pulso**: `| C . G . |` = do 2 pulsos y sol 2 pulsos (4/4).
- Si un compás tiene menos símbolos que pulsos y ningún `.`, se reparte a partes iguales: `| C G |` = 2 + 2; `| C |` = compás entero.
- `%` = repetir el compás anterior. `N.C.` = sin acorde.
- Repetición de un bloque: `[ | C | G | ] x2`.
- Símbolos de acorde: cifrado americano que **Tonal sepa analizar** (`Am7`, `F/A`, `Gsus4`, `Bbmaj7`, `E7#9`). Un símbolo que no se puede analizar es un error de validación.

Ejemplo: "Let It Be"-tipo, do mayor:
```
Estrofa (8c): | C . G . | Am . F . | C . G . | F . C . |  (×2)
Grados:      | I . V . | vi . IV . | I . V . | IV . I . |
```
Los grados se **calculan** (Tonal, dada la tonalidad de la sección): no se piden al LLM, para no tener dos datos que puedan contradecirse.

### 3.3 Cómo quedó implementado (2026-12-22, SONA-38)

Dato `chords` de la ficha (`ChordsValueSchema`, `src/shared/domain/songFacts.ts`):
```json
{
  "sections": [
    { "type": "verse", "occurrence": 1, "key": null, "progression": "| C . G . | Am . F . |", "confidence": "high" },
    { "type": "bridge", "occurrence": 1, "key": null, "progression": null, "confidence": "low" }
  ]
}
```
- Sin `label` (la pone el formateador, ADR 0012 D9) y sin procedencia por sección: la procedencia es la del valor entero. `id`, `bars`, `repeatOf` y `notes` quedan fuera del MVP.
- `occurrence` la calcula Sona por el orden. `confidence` es `null` en lo que escribe la autora.
- `progression: null` = no se conocen los acordes de esa sección, o la IA los escribió con un error. 
- **Estructura y acordes son un solo dato** (`chords`; 2026-12-22, SONA-40): la estructura es la lista de secciones. Varias secciones sin ningún acorde se guardan como estructura; una sola sin acordes, no. Si la IA ya había dado acordes, una respuesta sin ellos no los sustituye. El campo `structure` del esquema queda sin usar.
- **Gramática** (`src/shared/music/progression.ts`): se pueden omitir la primera y la última barra; un `.` al principio de un compás mantiene el acorde del anterior; `%` va solo en su compás; los bloques `[ … ] xN` no se anidan y N va de 2 a 32. **No se comprueba** que los pulsos cuadren con el compás de la canción.
- **Grados** (`chordDegree`, `src/shared/music/degrees.ts`): la alteración es respecto a la escala de la propia tonalidad (en la menor, F = VI y G♯° = ♯vii°). No muestran el bajo ni detectan dominantes secundarias (E7 en do = III7). Por confirmar por el `musicologo`.
- **Pendiente** de 4.4: el aviso "¿tonalidad incorrecta?".

## 4. Estructura: qué puede hacer cada parte y con qué fiabilidad

### 4.1 Reglas sobre la letra sincronizada (LRCLIB), sin LLM
LRCLIB devuelve muchas letras con marca de tiempo por línea (LRC). Con ellas se obtiene un esqueleto **objetivo**:
1. **Bloques:** separar líneas en bloques cuando hay una línea vacía o un hueco > 4 s entre líneas.
2. **Estribillo:** bloques cuyo texto se repite (similitud normalizada ≥ 0,8, sin mayúsculas ni puntuación) ≥ 2 veces. El bloque repetido más largo es el estribillo.
3. **Estrofas (`verse`):** bloques no repetidos de longitud parecida entre sí (mismo número de líneas ± 1).
4. **Instrumentales:** el tiempo antes de la primera línea es la intro; huecos > 8 s entre bloques son interludio o solo; lo que queda tras la última línea, el outro.
5. **Duración en compases:** `compases ≈ duraciónSegundos × tempo / 60 / pulsosPorCompás`, redondeado al múltiplo de 2 más cercano (las secciones de pop casi siempre tienen 4, 8 o 16 compases). Si el redondeo cambia más de un 15 %, marcar "duración dudosa".

### 4.2 LLM
- **Pedirle:** nombre de cada sección, acordes por sección, modulaciones, sensación rítmica y ganchos. Con el esqueleto de 4.1 como entrada, el LLM solo tiene que **etiquetar y completar**, no adivinar la forma.
- **Fiabilidad esperada** (estimación cualitativa, a medir en el criterio de "hecho" de M1):
  - Canciones muy conocidas: estructura **buena**; acordes **razonables** (la progresión principal suele ser correcta; fallan inversiones, acordes de paso y el puente).
  - Canciones poco conocidas o recientes: **baja**; tiende a inventar progresiones genéricas (I–V–vi–IV). Por eso debe poder responder "no lo sé".
  - Número de compases sin letra sincronizada: **poco fiable**.
- Con búsqueda web la fiabilidad mejora en canciones conocidas, pero las webs de acordes suelen dar acordes de guitarra con cejilla: hay que pedir explícitamente el sonido real.

> **Medido (2026-12-24, SONA-53)** con 4 canciones. De memoria, la IA dio acordes solo en "Live Forever". Buscando en internet los dio en las 4 y el ámbito en 3, y a la autora le suenan bien los principales. La duración de los acordes, las repeticiones y las secciones del final siguen siendo aproximadas. Tabla y costes en la [ADR 0006](../decisiones/0006-control-gasto-ia.md).
>
> **Implementado (SONA-56):** la petición de acordes busca en internet, puede abrir páginas, pide transportar los acordes con cejilla o afinación más grave y enlaza sus fuentes. No se piden ni se guardan las letras que acompañen a los acordes. El ámbito se lee también en minúsculas (`d3`).

### 4.3 Instrucciones mínimas para el LLM (contenido, no prompt final)
- Responder en el esquema JSON de 3.1 (salida estructurada).
- Acordes **en sonido real** y en la tonalidad indicada; si la fuente usa cejilla, transportar.
- Cada sección con `confidence`: `high` | `medium` | `low`; si no conoce los acordes de una sección, `progression: null`.
- No inventar duración en compases si no tiene el esqueleto.
- Citar fuentes si usa búsqueda web.

### 4.4 Validación por reglas antes de mostrar
- Todos los símbolos se analizan con Tonal.
- Si más del 30 % de los acordes no pertenecen a la tonalidad declarada ni son préstamos habituales (♭III, ♭VI, ♭VII, iv, V/x), avisar "¿tonalidad incorrecta?" y proponer la tonalidad que mejor explica los acordes (perfil de tonalidad sobre las notas de los acordes).
- Si el número de compases de una sección no cuadra con su progresión, prevalece la progresión y se marca.

## 5. Recomendación para el corte M1

- **Entra barato en M1:** tonalidad, tempo, compás, progresión por secciones del LLM (por verificar), grados calculados y el esqueleto de 4.1 si hay letra sincronizada.
- **Puede esperar:** ámbito de la melodía, ganchos y descripción del piano original (texto libre del LLM, también barato si va en la misma llamada).
- **Fuera:** extraer acordes del audio.

La autora confirma (2026-12-04) que le sirven el **ámbito de la melodía** y los **acordes transportados a la tonalidad del arreglo**. Los dos entran en la ficha; el transporte solo tiene sentido cuando hay arreglos (M2), pero es barato (reglas, sin IA).

## 6. Ámbito de la melodía y acordes transportados

### 6.1 Ámbito de la melodía
- **Dato:** `{ lowest: midi, highest: midi, provenance }` de la **melodía vocal en la tonalidad original**. Se muestra como "la3 – mi5 (una 12.ª)", con el intervalo en semitonos y su nombre.
- **Fuentes**, por orden de preferencia:
  1. **La autora** (editado por mí).
  2. **De lo tocado (M2):** en un arreglo, la línea superior de la voz 1 de la MD ([manos-y-voces.md](manos-y-voces.md), B.2), transportada de vuelta a la tonalidad original. Se ofrece como "Ámbito según tu arreglo"; no sustituye al dato de la ficha sin confirmación.
  3. **LLM** (por verificar): pedirlo como nombres de nota con octava y `confidence`. Fiabilidad baja: suele acertar el carácter (grave o agudo) pero no la nota exacta.
- **Vista en la tonalidad del arreglo:** el ámbito se transporta con el mismo intervalo que los acordes (6.2). Avisos útiles para la MD (umbrales orientativos):
  - nota más grave por debajo de do4: "la melodía baja a la zona de la MI";
  - nota más aguda por encima de do6: "la melodía queda muy aguda: valora tocarla una octava abajo";
  - ámbito > 2 octavas: aviso informativo.
- La melodía vocal masculina suena una octava por debajo de lo que se escribe en clave de sol; el dato se guarda **en sonido real** y la vista lo indica.

> **Cómo quedó implementado (2026-12-22, SONA-39).** El dato es `melodyRange`, en MIDI del piano (21–108). La IA lo da en la misma llamada que los acordes, y al rellenar la ficha, como notas con octava científica (`A3`, `Bb4`; C4 = do central), con confianza propia y sin fuente obligatoria. Se le pide solo la voz principal, en sonido real, y que lo deje vacío si no lo recuerda.
> - **Validación:** se descarta solo el ámbito, sin tocar los acordes, si una nota no se lee, está fuera del piano, el orden está invertido o hay **más de 3 octavas** (36 semitonos). El tope es orientativo: a partir de 2 octavas ya se avisa, y más de 3 suele indicar una octava equivocada o que se han mezclado coros o instrumentos. No limita lo que escribe la autora.
> - **Lo que no se detecta:** una octava equivocada en las dos notas a la vez da un ámbito válido. Por eso se muestra siempre «por verificar».

### 6.2 Acordes transportados a la tonalidad del arreglo
- **Intervalo de transporte:** de la tónica original a la tónica del arreglo, eligiendo el sentido más corto (≤ 6 semitonos). Si el arreglo cambia de modo (canción en mayor y arreglo en menor), no se transporta automáticamente: se avisa.
- **Cada acorde** se transporta con Tonal (fundamental y bajo del acorde con barra) y se **deletrea en la tonalidad de destino** con las reglas de [ortografia.md](ortografia.md) (regla 2 para la fundamental). Ejemplo: progresión en mi mayor `| E . B . | C#m . A . |` transportada a mi♭ mayor da `| Eb . Bb . | Cm . Ab . |`, no `D# …`.
- **Precisiones (2026-12-22, SONA-39):** el **tritono** (igual de lejos en los dos sentidos) se transporta siempre hacia arriba, para no llevar la melodía a la zona de la MI. Los acordes **cromáticos** conservan su grado, salvo que quede una doble alteración o un nombre raro (regla 5 de ortografía): el ♭VI de re♭ mayor se escribe `A`, no `Bbb`. El **bajo** conserva su intervalo con la fundamental (`C#/E#`, no `C#/F`).
- **Los grados no cambian** al transportar: es la forma de comprobar que el transporte es correcto.
- **Modulaciones:** cada sección con `key` propia se transporta con el mismo intervalo.
- **Presentación:** selector "Original / Mi arreglo" en la ficha y en el panel lateral de P4. En el panel lateral, por defecto "Mi arreglo". La procedencia y la confianza son las del dato original (transportar no lo verifica).
- **Caso límite:** si un arreglo cambia de tonalidad a mitad de la partitura, el panel usa la tonalidad del compás donde está el cursor.
