# Notación del MVP

> Agente `musicologo`. Fase M2. Responde a la pregunta 5 de `producto` y completa la 2 (cómo partir figuras según el compás).
> Alcance (H-047, H-053): sistema de piano con dos pentagramas, clave, armadura, compás, notas, acordes, silencios, puntillos, alteraciones, ligaduras de prolongación y dos voces por mano.
> Referencia de estilo: E. Gould, *Behind Bars* (convenciones de grabado actuales), adaptado a la práctica de partituras de pop.

**Tresillos importados** (decisión de la autora, 2026-12-04): aunque la notación de tresillos es F3, los que llegan en un MusicXML importado **se conservan, se dibujan (número 3 y corchete si no hay barra), se reproducen y se exportan**. En el MVP solo se pueden borrar o sustituir como grupo entero.

## 1. Sistema y pentagramas

- Llave que une los dos pentagramas; barras de compás que los atraviesan.
- MD en clave de sol; MI en clave de fa. **Sin cambios de clave ni 8va en el MVP**: las notas muy agudas o graves se escriben con líneas adicionales. Límite práctico de legibilidad: unas 4 líneas adicionales (MD hasta ~do7; MI hasta ~do1). Cambios de clave y 8va, F3 o posterior.
- Indicación de tempo al inicio: `♩ = 90` (en compases compuestos, `♩. = 60`). Se repite donde cambie.
- Armadura en cada sistema; compás solo al inicio y donde cambie.

## 2. Partir duraciones en figuras (notas y silencios)

Es una función pura, `toNotatedDurations(posición, duración, compás, tipo: nota|silencio) → figuras[]`, que usan el cuantizador, el editor (al cambiar una duración con la paleta) y la importación. Figuras admitidas: redonda a fusa, con 0 o 1 puntillo (el doble puntillo se admite al importar y en la paleta, pero el cuantizador no lo genera).

### 2.1 Niveles métricos por compás

| Compás | Límites que deben verse siempre ("grupos") | Pulso | Subdivisión |
|---|---|---|---|
| 2/4 | — | negra | corchea |
| 3/4 | — | negra | corchea |
| 4/4 | **mitad del compás** (tiempo 3) | negra | corchea |
| 2/2 | — | blanca | negra |
| 6/8 | **cada negra con puntillo** | negra con puntillo | corchea |
| 9/8, 12/8 | **cada negra con puntillo** | negra con puntillo | corchea |
| 5/4, 7/8 y otros | según agrupación (5/4 = 3+2 por defecto; 7/8 = 2+2+3) **[arquitecto: el compás necesita guardar su agrupación]** | denominador | — |

### 2.2 Reglas para notas

1. **Barra de compás:** nunca se cruza. Se parte y se liga.
2. **Límite de grupo** (tabla 2.1): una nota no lo cruza, salvo que empiece justo en el inicio de un grupo y cubra grupos completos (redonda en 4/4; blanca con puntillo desde el tiempo 1 en 4/4; negra con puntillo × 2 en 6/8 = blanca con puntillo).
   - **Excepción de síncopa** (pop, activada por defecto): en 4/4, una **blanca en el tiempo 2** se escribe como blanca (negra–blanca–negra).
3. **Notas a contratiempo** (que no empiezan en un pulso): si cruzan el pulso siguiente, se parten en ese pulso.
   - **Excepción de síncopa** (activada por defecto): **corchea–negra–corchea** dentro de una mitad de 4/4 o dentro de 2/4; la negra puede ir en el "y" del tiempo 1 o del 3. En 3/4, también en el "y" del 1 y del 2.
4. **Notas en pulso** pueden cubrir varios pulsos dentro de su grupo si la duración es representable: negra con puntillo en el tiempo 1 o 3 de 4/4. Una negra con puntillo en el tiempo 2 cruza la mitad → negra ⁀ corchea.
5. **Duración no representable** (por ejemplo, 5 corcheas): se parte recursivamente por el **límite métrico más fuerte** que quede dentro del tramo, hasta que cada trozo sea una figura (con 0 o 1 puntillo). Así los trozos ligados quedan alineados con los pulsos.

Ejemplos en 4/4 (posición: duración → resultado):

| Posición | Duración | Resultado |
|---|---|---|
| 0 | 1 | redonda |
| 0 | 3/4 | blanca con puntillo |
| 1/4 (tiempo 2) | 1/2 | **blanca** (excepción de síncopa) |
| 1/4 (tiempo 2) | 3/8 | negra ⁀ corchea (cruza la mitad) |
| 1/8 ("y" del 1) | 1/4 | **negra** (corchea–negra–corchea) |
| 3/8 ("y" del 2) | 1/4 | corchea ⁀ corchea (cruza la mitad) |
| 1/8 | 3/8 | corchea ⁀ negra (parte en el tiempo 2) |
| 0 | 5/8 | blanca ⁀ corchea |
| 7/8 ("y" del 4) | 1/2 | corchea ⁀ (barra) ⁀ negra con puntillo |

En 6/8:

| Posición | Duración | Resultado |
|---|---|---|
| 0 | 3/8 | negra con puntillo |
| 0 | 3/4 | blanca con puntillo |
| 1/8 | 1/4 | negra (dentro del primer grupo) |
| 1/4 | 1/4 | corchea ⁀ corchea (cruza el grupo) |

### 2.3 Reglas para silencios (más estrictas)

1. **Silencio de compás:** si una voz no tiene notas en todo el compás, se escribe un silencio de redonda **centrado**, sea cual sea el compás (también en 3/4 o 6/8).
2. Los silencios **no se sincopan**: se parten en cada pulso, salvo:
   - en 4/4, silencio de blanca en el tiempo 1 o en el 3;
   - en compuestos, silencio de negra con puntillo para un pulso completo.
3. **Sin silencios con puntillo en compases simples** (se escribe silencio de negra + silencio de corchea).
4. Dentro de un pulso, se parten por subdivisión: en el pulso `1 e y a` con nota solo en la "a": silencio de corchea + silencio de semicorchea + nota.

### 2.4 Barras (agrupación de corcheas y menores)

- Se agrupan **por pulso** (en 6/8, por negra con puntillo).
- En 4/4 y 2/4 se permite agrupar 4 corcheas seguidas dentro de una mitad del compás si no hay figuras menores (convención común en pop).
- Las barras **nunca** cruzan la mitad de un 4/4, ni la barra de compás, ni pasan de una voz a otra.
- Los silencios cortan la barra en el MVP (sin barras sobre silencios).

## 3. Plicas

- **Una sola voz en el compás:** dirección por la nota más alejada de la línea central (por encima → plica abajo; por debajo → arriba; en la línea central → abajo). Para un grupo con barra, decide la nota más alejada del grupo.
- **Dos voces en el compás (en ese pentagrama):** voz 1 siempre arriba, voz 2 siempre abajo, **en todo el compás**, aunque la voz 2 solo tenga notas en una parte.
- Override manual de dirección de plica: F3 (no es necesario en el MVP).

## 4. Reglas de dos voces

### 4.1 Silencios por voz
- Invariante del modelo: **cada voz presente llena el compás exacto** (notas + silencios).
- **Voz 2 ausente** en un compás (sin notas): no se dibuja nada de la voz 2 (ni silencio de compás).
- **Voz 2 presente en parte del compás:** sus silencios se dibujan, desplazados hacia abajo; los de la voz 1, hacia arriba. Una pianista los espera para leer el ritmo de cada voz.
- Cada silencio puede marcarse **oculto** a mano (H-053 CA2, "se muestran o se ocultan de forma legible"); se exporta a MusicXML como `print-object="no"`, que MuseScore respeta.
- **Fusión de silencios** (deseable): si las dos voces tienen un silencio idéntico (misma posición y figura) a la vez, se dibuja uno solo, centrado.
- La voz 1 vacía en un compás donde la voz 2 tiene notas: silencio de compás de la voz 1, desplazado hacia arriba.

### 4.2 Notas compartidas (unísono entre voces)
Cuando las dos voces tienen la **misma altura en el mismo ataque**:
- **Misma figura** (o las dos negras o menores, sin puntillo distinto): **una sola cabeza** con dos plicas (una hacia arriba y otra hacia abajo).
- **Cabezas distintas** (blanca en voz 1 y negra en voz 2) o puntillo solo en una: dos cabezas, una al lado de la otra.
- En el modelo, la nota **existe en las dos voces** (dos notas). La reproducción y la exportación MIDI la **funden**: misma mano, misma altura, mismo ataque → suena una vez, con la duración mayor.
- **[arquitecto/front]** VexFlow junta voces con `Formatter.joinVoices`, pero la cabeza compartida y los desplazamientos de cabeza entre voces pueden necesitar código propio. Conviene incluirlo en el *spike* de VexFlow.

### 4.3 Colisiones
- Segunda entre voces (voz 1 en re5, voz 2 en do5 a la vez): la cabeza de la voz 2 se desplaza a la derecha.
- Voz 2 por encima de la voz 1 (cruce): se dibuja tal cual; las plicas siguen la voz.
- Puntillos: en la voz 2 bajo una línea, el puntillo va en el espacio de abajo.

### 4.4 Ligaduras entre voces
- Una ligadura de prolongación une dos notas de **la misma altura y la misma voz**. Entre voces distintas, fuera del MVP (si llega por MusicXML, se pierde con aviso).
- En un acorde, la ligadura es por nota.
- Curvatura: en la voz 1 hacia arriba, en la voz 2 hacia abajo; con una sola voz, opuesta a la plica.

## 5. Alteraciones
Ver [ortografia.md](ortografia.md), sección 4. Recordatorio: el estado de las alteraciones dentro del compás es **del pentagrama**, compartido por las dos voces.

## 6. Qué conserva el MusicXML (H-060 CA2) — mapeo mínimo

| Concepto Sona | MusicXML |
|---|---|
| Pentagramas MD/MI | una `part` con `<staves>2</staves>`; cada nota con `<staff>` |
| Voces | `<voice>`: 1 y 2 en MD; 5 y 6 en MI (convención de MuseScore) con `<backup>` entre voces |
| Figura y puntillo | `<type>` + `<dot/>` + `<duration>` en divisiones |
| Ligadura de prolongación | `<tie type="start|stop"/>` + `<notations><tied/>` |
| Ortografía | `<step>`, `<alter>`, `<octave>`; alteraciones visibles en `<accidental>` |
| Silencio oculto | `<note print-object="no"><rest/>` |
| Silencio de compás | `<rest measure="yes"/>` |
| Anacrusa | `<measure implicit="yes" number="0">` |
| Tresillo (solo importado en el MVP) | `<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes>` + `<notations><tuplet type="start|stop"/>` |
| Tonalidad | `<key><fifths/><mode/></key>` |

**[arquitecto]** El serializador es suyo; aquí solo se fija qué debe conservarse y la numeración de voces que espera MuseScore.

## 7. Casos límite (tests)

| Caso | Esperado |
|---|---|
| 4/4, nota de 3 pulsos en el tiempo 2 | **negra ⁀ blanca** (cruza la mitad y la excepción de síncopa solo cubre la blanca de 2 pulsos) |
| 4/4, nota de 2 pulsos en el tiempo 2 | blanca |
| 3/4, compás vacío | silencio de redonda centrado |
| 6/8, silencio de 3 corcheas en la posición 0 | silencio de negra con puntillo |
| 4/4, silencio de 3 pulsos desde el tiempo 1 | silencio de blanca + silencio de negra |
| 4/4, silencio de 3 pulsos desde el tiempo 2 | silencio de negra + silencio de blanca |
| Voz 2 solo en los tiempos 3–4 | voz 2: silencio de blanca + notas; plicas de la voz 1 arriba en todo el compás |
| Unísono negra–negra entre voces | una cabeza con dos plicas; suena una vez |
| Unísono blanca (voz 1)–negra (voz 2) | dos cabezas juntas |
| Nota ligada por encima de la barra con alteración | alteración solo en la primera |

## 8. En código (2026-12-25, SONA-59)

En `src/shared/music/`: `toNotatedDurations`, `normalizeVoice` (y `normalizeDocument`, que además quita las ligaduras sueltas), `beamGroups` y `toPlaybackNotes`. Lo que este documento no cerraba y cómo ha quedado:

- **Agrupación por defecto** de otros compases: de dos en dos y, si son impares, el último de tres. El 5 es 3+2.
- **Silencios en 3/8, 5/8, 7/8 y parecidos:** un silencio puede llenar un grupo entero (negra, o negra con puntillo en los de tres). En 5/4 se parten por pulso.
- **6/8, silencio de dos corcheas:** dos silencios de corchea, también al principio del pulso.
- **Barras con denominador 8 o 16:** por grupo, no por pulso: 3/8 entero, 7/8 en 2+2+3.
- **3/4:** las corcheas van por pulso, de dos en dos.
- **Posiciones de fusa:** dentro del pulso se aplica la misma regla de los contratiempos, una escala más abajo.
- **Silencios ocultos:** no se juntan con los visibles. Una voz 2 que solo tiene silencios se quita aunque estén ocultos.
- **Compás vacío:** el modelo guarda figuras que lo llenan; se dibuja como silencio de compás.
