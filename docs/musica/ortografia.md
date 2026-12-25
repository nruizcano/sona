# Ortografía enarmónica y alteraciones

> Agente `musicologo`. Fase M2. Responde a la parte de ortografía de la pregunta 2 de `producto` (H-047 CA4).

## 1. Problema

El MIDI da números (66), la partitura necesita nombres (fa♯4 o sol♭4). Una mala ortografía hace ilegible una partitura correcta en ritmo. Dos decisiones distintas:
1. **Deletreo:** qué nombre tiene cada nota (paso + alteración + octava).
2. **Alteraciones visibles:** qué alteraciones se dibujan, dada la armadura y lo que ya se ha escrito en el compás.

Las dos son **reglas puras** sobre primitivas de Tonal (escala de la tonalidad, transposición, intervalos, `Chord.detect`). No hace falta LLM.

## 2. Tonalidad de referencia

- Cada compás tiene una tonalidad `{tonica, modo}` (por ejemplo, `{re, mayor}`), heredada del arreglo o de un cambio de tonalidad. La armadura se deriva de ella. El **modo** importa aunque la armadura sea la misma: en la menor (Am) la sensible es sol♯, en do mayor (C) lo habitual es la♭ como préstamo.
- Si la tonalidad es desconocida (MIDI importado sin meta-evento de tonalidad), se **estima** con perfiles de Krumhansl–Kessler: correlación del histograma de clases de altura (ponderado por duración) con los 24 perfiles rotados; gana la mayor. Entre relativas (do mayor y la menor), desempatan la nota del bajo del primer y último acorde y la presencia de la sensible elevada (sol♯ en la menor). Se muestra como "Tonalidad estimada: …", editable.
- Modos (dórico, mixolidio…): fuera del MVP como modo de deletreo; se escriben con la armadura de la mayor o menor más cercana que elija la autora.

## 3. Algoritmo de deletreo

Para cada nota, en orden de prioridad (la primera regla que decide, gana):

### Regla 0. Bloqueo manual
Si la autora cambió la ortografía de esa nota (H-048 "cambiar la ortografía"), se respeta siempre, también al cambiar de tonalidad o re-cuantizar. Se guarda como `spellingLocked`.

### Regla 1. Notas diatónicas
Si la clase de altura pertenece a la escala de la tonalidad (en menor, a la menor **armónica y melódica**: incluye el 6.º y 7.º grados elevados), se usa el nombre de la escala.
- Re mayor (D): 66 → fa♯. La menor (Am): 68 → sol♯ (sensible).

### Regla 2. Contexto de acorde
Si las notas que suenan a la vez en esa mano (o en las dos, si en esa mano hay menos de tres) forman un acorde reconocible con `Chord.detect`, las notas del acorde se deletrean con la ortografía del acorde. La **fundamental** se elige entre sus enarmonías con este orden:
1. La que pertenece a la escala de la tonalidad.
2. La que da el acorde con menos alteraciones respecto a la armadura.
3. La más cercana a la tónica en el círculo de quintas.

Ejemplos en do mayor (C):
- mi–sol♯–si (E) → sol♯, no la♭ (dominante secundaria de la menor, V/vi).
- la♭–do–mi♭ (A♭) → la♭ y mi♭ (♭VI, préstamo de do menor).
- re–fa♯–la (D, V/V) → fa♯.
- si♭–re–fa (B♭, ♭VII) → si♭.

### Regla 3. Contexto melódico (notas no explicadas por el acorde)
Dentro de la misma voz:
- Nota cromática que **resuelve un semitono arriba** a una nota diatónica → sostenido de la letra inferior: do–do♯–re.
- Nota cromática que **resuelve un semitono abajo** → bemol de la letra superior: re–re♭–do.
- Paso cromático ascendente → sostenidos; descendente → bemoles.

### Regla 4. Tabla por defecto (sin contexto suficiente)
Intervalo en semitonos desde la tónica → grado escogido:

| Semitonos | Mayor | Menor |
|---|---|---|
| 1 | ♯1 (do♯ en C: V/ii) | ♭2 (si♭ en Am: napolitana) |
| 3 | ♭3 (mi♭ en C: préstamo) | (diatónico) |
| 4 | (diatónico) | ♯3 (do♯ en Am: tercera de picardía, V/iv) |
| 6 | ♯4 (fa♯ en C: V/V) | ♯4 (re♯ en Am) |
| 8 | ♭6 (la♭ en C: ♭VI) | (diatónico) |
| 10 | ♭7 (si♭ en C: ♭VII) | (diatónico) |

Estas preferencias reflejan los cromatismos más frecuentes en pop (préstamos modales ♭III, ♭VI, ♭VII; dominantes secundarias de ii y V).

### Regla 5. Coherencia y límites
- **Coherencia en el compás:** dentro del mismo compás y pentagrama, una misma clase de altura sin motivo armónico para cambiar conserva el deletreo de su primera aparición (menos alteraciones).
- **Intervalos simultáneos:** entre notas simultáneas de un mismo pentagrama, evitar la misma letra con alteraciones distintas (do y do♯ a la vez → do y re♭), salvo que el acorde lo exija.
- **Dobles alteraciones** (𝄪, 𝄫) y **mi♯, si♯, do♭, fa♭**: solo si la tonalidad tiene ≥ 5 alteraciones o si lo exige un acorde en una tonalidad con ≥ 4. Si no, se usa la enarmonía simple. Ejemplo: en mi mayor (E), V/vi = sol♯7 (G#7) → si♯ es correcto y se escribe así. En do mayor, nunca si♯.
- **Caso límite, acorde de séptima de dominante con novena aumentada** (mi7♯9, E7#9): la ♯9 formal es fa𝄪; en pop se lee mejor sol. Regla: en acordes de dominante, la ♯9 se escribe como tercera menor (sol sobre mi).
- **Acorde de séptima disminuida:** sin contexto de resolución, se deletrea por terceras menores desde la sensible de la siguiente fundamental si se conoce; si no, desde la nota del bajo.

## 4. Alteraciones visibles

Estado por pentagrama, compás, letra y **octava**:
1. Al empezar el compás, el estado de cada letra es el de la armadura.
2. Una nota muestra alteración si su alteración difiere del estado actual de su letra y octava. Tras mostrarla, el estado cambia hasta el final del compás. **El estado es del pentagrama, compartido por las dos voces.**
3. **La continuación de una ligadura** en el compás siguiente no muestra alteración (ni actualiza el estado).
4. **Alteraciones de cortesía** (sin paréntesis en el MVP; con paréntesis opcional en la F3):
   - En el compás siguiente a una alteración accidental, la primera nota con esa letra (en cualquier octava) muestra su alteración aunque coincida con la armadura. Ejemplo en C: `| fa♯ … |` y en el compás siguiente `| fa♮ … |`.
   - En el mismo compás, la misma letra en otra octava con otra alteración: se muestra.
5. **Cambio de tonalidad:** la nueva armadura se dibuja al inicio del compás; si se quitan alteraciones, se dibujan becuadros de cancelación (convención de MuseScore).

## 5. Transporte del arreglo

Al transportar un arreglo (otra tonalidad): `midi += intervalo`, la tonalidad se transporta con Tonal y se repite el deletreo con las reglas 1–5. Las notas bloqueadas se transportan por **intervalo** (conservando su relación con la tonalidad: un sol♯ en C pasa a la♯ en D, no a si♭).

## 6. Casos límite (tests)

| Contexto | Notas | Esperado |
|---|---|---|
| Do mayor, acorde mi–sol♯–si | 64, 68, 71 | mi, **sol♯**, si |
| Do mayor, acorde la♭–do–mi♭ | 68, 72, 75 | **la♭**, do, **mi♭** |
| La menor, melodía mi–fa–sol♯–la | 64, 65, 68, 69 | sol♯ (sensible) |
| Do mayor, melodía re–do♯–do (descendente) | 62, 61, 60 | re, **re♭**, do |
| Do mayor, melodía do–do♯–re | 60, 61, 62 | do, **do♯**, re |
| Fa♯ mayor (F#), nota 65 | 65 | **mi♯** (diatónica) |
| Do mayor, nota 65 con fa♯ antes en el compás | — | fa con **becuadro** |
| Do mayor, fa♯ ligado por encima de la barra | — | sin alteración en la continuación; el siguiente fa del compás nuevo, con becuadro de cortesía si es natural |
| Mi7♯9 (E7#9) | 64, 68, 74, 79 | mi, sol♯, re, **sol** |
| Nota con ortografía cambiada a mano y cambio de tonalidad | — | se mantiene la elegida |

## 7. En código (2026-12-25, SONA-59)

En `src/shared/music/`: `spellPitch` (una nota con su contexto), `spellMeasures` (toda la partitura) y `accidentalsToDisplay`. Precisiones:

- **Acordes:** se reconocen con plantillas propias, no con `Chord.detect` de Tonal: dan el nombre exacto de cada nota y permiten escribir la ♯9 como tercera menor. Si suenan notas de paso y no forman un acorde conocido, deciden las reglas siguientes.
- **Menor:** el 6.º y el 7.º elevados (regla 1) ceden ante un acorde reconocido (regla 2). Así la♭ mayor en la menor es la♭–do–mi♭, no sol♯–do–mi♭.
- **Coherencia en el compás (regla 5):** se aplica cuando ni el acorde ni la melodía deciden. En do–do♯–re–re♭–do se escriben las dos formas.
- **Dobles alteraciones:** se quitan siempre que no sean de la escala, como ya hacía la ficha.
- **Ligaduras:** la continuación lleva el mismo nombre que la nota de la que viene.
- **Alteración oculta a mano:** no cuenta como escrita; la siguiente nota igual sí la muestra.
- **Pendiente:** estimar la tonalidad de un MIDI sin ella (§2) llegará con la importación.
