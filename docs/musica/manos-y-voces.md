# Reparto entre manos y separación en dos voces

> Agente `musicologo`. Fase M2. Responde a las preguntas 3 y 4 de `producto` (H-046, H-053 CA6, H-024 CA3).
> En el MVP **mano = pentagrama**: mano derecha (MD) en clave de sol, mano izquierda (MI) en clave de fa. Notación cruzada entre pentagramas, fuera del MVP.

---

## Parte A. Reparto entre manos

### A.1 Qué sabemos musicalmente
- En un cover de pop la textura típica es: MI con bajo y acordes (o arpegios) en el registro grave y medio; MD con melodía arriba y relleno armónico debajo.
- La zona dudosa es el **registro medio (aprox. do3–sol4)**: notas interiores de acordes, rellenos y cruces.
- Lo que manda físicamente: **una mano abarca como mucho una novena o una décima** según la mano (la autora, la décima: 16 semitonos), **toca como mucho 5 notas a la vez** y **se mueve con continuidad** (no salta tres octavas para volver enseguida).

### A.2 Algoritmo: coste mínimo con búsqueda en haz

1. Agrupar en **franjas**: cada ataque cuantizado (acorde) es una franja. En cada franja hay notas nuevas y notas que siguen sonando de franjas anteriores (ya asignadas).
2. **Candidatos por franja:** ordenar las notas nuevas por altura; las asignaciones posibles son los **puntos de corte** *k* = 0…n (las *k* más graves a MI, el resto a MD). Sin cruces dentro de la franja. (n+1 candidatos; con 6 notas, 7.)
3. **Coste de un candidato**, dado el estado (posición de cada mano según la historia):

| Término | Fórmula orientativa | Peso inicial |
|---|---|---|
| Extensión imposible | por mano, (notas nuevas + que siguen sonando) con extensión > `maxSpan` (16) → +∞; > 12 semitonos → `(ext − 12)²` | ∞ / 1 |
| Más de 5 notas en una mano | +∞ | — |
| Registro | por nota en MI: `max(0, altura − 60) / 6`; por nota en MD: `max(0, 55 − altura) / 6` | 1 |
| Movimiento | por mano con notas: `|centro_actual − centro_previo| / 12`, donde centro = media de alturas | 1,5 |
| Cruce de manos | si la nota más grave de MD queda por debajo de la más aguda de MI (contando las que siguen sonando) | 4 |
| Mano vacía mucho tiempo | no se penaliza (una mano puede descansar) | — |

4. **Búsqueda en haz** (*beam search*): se conservan las 16 mejores historias; cada una guarda la última posición conocida de cada mano (aunque esa mano no haya tocado en la franja anterior). Al final, gana la historia de menor coste.
5. **Confianza:** para cada franja, la diferencia de coste entre el mejor candidato y el segundo. Si es pequeña (< 0,5), las notas de esa franja se marcan como **"reparto dudoso"**; la interfaz puede resaltarlas para revisarlas primero (deseable).

`maxSpan` por defecto: **16 semitonos (décima mayor)**, porque la autora llega a la décima (2026-12-04). Es un parámetro de Ajustes (por ejemplo, "Extensión de mano: octava / novena / décima"). La penalización suave empieza en 12 semitonos (más allá de la octava la mano está abierta y es menos probable), y más de 16 es imposible.

### A.3 Otros modos y reglas
- **Punto de división fijo** (alternativa sencilla, en Ajustes o en Ajustar pulso): todo lo que está por debajo de una nota (por defecto do4) va a MI. Útil como plan B y para comparar.
- **Grabación en directo:** la cascada necesita el color de la mano **en el momento del ataque**, sin mirar adelante. Se usa la misma búsqueda en haz de forma causal (decide con lo que ha llegado). Al parar, se repite con la toma completa; el color de alguna nota puede cambiar. **[front]** Aceptable si la cascada repinta al parar.
- **MIDI importado con dos pistas o canales:** se respetan (ver [cuantizacion.md](cuantizacion.md), 11). Solo se reparte si hay una.
- **MusicXML:** trae los pentagramas; no se reparte.
- **Corrección manual** (H-046 CA2): "mover al otro pentagrama" cambia la mano de la nota, la quita de su voz y la añade a la voz 1 de la otra mano en la misma posición (o a la voz 2 si en la voz 1 hay una figura distinta en ese punto). La siguiente re-cuantización de esa toma no deshace lo corregido: las correcciones manuales viven en la partitura, y re-cuantizar genera un borrador nuevo.

### A.4 Fiabilidad esperada
- En la literatura, los mejores métodos estadísticos de separación de manos rondan el **90 % de notas bien asignadas** sobre repertorio clásico (por ejemplo, 90,8 % en el conjunto PIG, Penner y Hindle, 2026). Los métodos de seguimiento de la posición de la mano (filtro de Kalman, Hadjakos et al.) y los HMM de Nakamura et al. están en ese orden.
- Para covers de pop con textura melodía + acompañamiento, el reparto es más fácil que en Bach: **estimación propia, 90–97 % de notas bien**, con los errores concentrados en notas interiores del registro medio. Se valida con el banco de pruebas ([README.md](README.md)).
- Objetivo de aceptación propuesto: en los 8 compases del criterio de "hecho" del MVP, **≤ 3 notas** que haya que mover de pentagrama.
- Fuentes (consultadas 2026-12-04): [Penner y Hindle, *Statistical Models for Automatic Fingering-Annotated Piano Sheet Music Transcription*, arXiv 2609.28787](https://arxiv.org/abs/2609.28787) (resume también Hadjakos y Nakamura); [Nakamura et al., *Merged-output HMM for piano fingering of both hands*, ISMIR 2014](https://archives.ismir.net/ismir2014/paper/000251.pdf).

---

## Parte B. Separación en dos voces por mano

### B.1 Cuándo hace falta una segunda voz
En una voz, cada evento es un acorde (todas sus notas empiezan y acaban juntas) o un silencio, uno detrás de otro. Hace falta una segunda voz cuando en una mano hay **solapamientos parciales**: una nota sigue sonando mientras empieza otra que no acaba con ella.

Casos típicos de cover:
1. **MD: melodía larga sobre acompañamiento que se mueve.** Melodía (voz 1, plicas arriba) en blancas; debajo, corcheas de acorde (voz 2, plicas abajo).
   ```
   MD voz 1:  | mi5 blanca ------------ | re5 blanca ------------ |
   MD voz 2:  | sol4-do5 corchea ×4      | sol4-si4 corchea ×4      |
   ```
2. **MI: bajo pedal + acordes o arpegio por encima.** Bajo (voz 2, plicas abajo) en redondas o blancas; acordes o arpegio (voz 1, plicas arriba) en corcheas.
3. **Ritmos distintos en la misma mano** (melodía en síncopa y acompañamiento a tierra).

Convención (igual en los dos pentagramas): **voz 1 = la de arriba, plicas arriba; voz 2 = la de abajo, plicas abajo.**

### B.2 Algoritmo (por mano y por compás)

Entrada: las notas de la mano con ataque cuantizado y **final provisional** (antes de aplicar la absorción de legato, que depende de la voz).

1. **Normalizar solapamientos de legato:** si una nota sigue sonando menos de media unidad de rejilla tras el siguiente ataque y la distancia de altura entre ambas es ≤ 4 semitonos, se recorta (es legato de dedos, no polifonía).
2. **Comprobar homorritmia:** agrupar en acordes las notas con igual ataque e igual final. Si los acordes no se solapan entre sí → **una sola voz** (voz 1). Fin.
3. **Extraer la línea exterior:**
   - MD: la **línea superior** (*skyline*): en cada ataque, la nota más aguda.
   - MI: la **línea inferior**: en cada ataque, la nota más grave.
4. **Probar la partición** línea exterior / resto:
   - MD: línea superior → voz 1; resto → voz 2.
   - MI: línea inferior → voz 2; resto → voz 1.
   - Si **cada voz** queda sin solapamientos parciales → aceptar.
5. Si no, probar la partición alternativa por **duración**: las notas que se mantienen a través de otros ataques ("notas largas") forman una voz y el resto otra; la voz más aguda en promedio es la voz 1.
6. Si ninguna partición deja las dos voces limpias, usar la de menor número de conflictos y resolver cada conflicto restante **partiendo la nota larga con ligaduras** en cada ataque de su voz (sin pérdida: suena igual).
7. **Ámbito mínimo:** la voz 2 solo existe donde hace falta. En los compases donde la mano es homorrítmica, todo va a la voz 1 (aunque el compás anterior tuviera dos voces). Excepción: si un compás de una sola voz queda entre dos con dos voces y la línea exterior continúa, se mantiene la partición para no hacer "saltar" la melodía de voz (coherencia).
8. **Cruces de voz:** si la voz 2 queda por encima de la voz 1 en algún momento, se permite (es legal) pero se marca como dudoso.

Después, las duraciones se cuantizan por voz ([cuantizacion.md](cuantizacion.md), 7).

### B.3 "Todo en la voz 1" no es gratis
Aunque se desactive la separación automática, una sola voz **no puede** representar una nota larga sobre notas cortas. El mínimo imprescindible es el paso 6: partir la nota larga con ligaduras. Ejemplo:
```
Tocado (MD):  mi5 blanca, y debajo sol4 corchea ×4
Una voz:      [sol4-mi5] corchea ⁀ [sol4-mi5] corchea ⁀ … (mi5 ligada en cada acorde)
Dos voces:    voz 1 mi5 blanca; voz 2 sol4 corchea ×4
```
Suena igual, pero la versión con una voz es mucho más difícil de leer y de corregir.

### B.4 ¿Merece la pena en el MVP?
**Sí, en su versión sencilla** (pasos 1–7). Motivos:
- El caso que la autora puso como criterio de "hecho" (melodía y acompañamiento en la misma mano) es justo el caso 1, que la línea superior resuelve casi siempre.
- El algoritmo es determinista, local por compás y barato: se puede ejecutar al terminar cada compás durante la grabación.
- Sin él, el resultado mínimo (B.3) obliga a rehacer a mano casi todos los compases con melodía y acompañamiento.

Lo que **no** entra en el MVP: más de dos voces por mano, voces que pasan de un pentagrama a otro, y separación de "voces" dentro de una textura coral densa (se resuelve con el paso 6).

### B.5 Fiabilidad esperada
- No conozco cifras publicadas comparables para "dos voces por mano en covers de pop"; la separación de voces general (Chew y Wu, Kilian y Hoos, McLeod y Steedman) es un problema más amplio.
- **Estimación propia:** con la textura melodía + acompañamiento, la mayoría de compases (orden de 8 de cada 10) deberían salir bien sin corregir; fallan sobre todo los compases donde la melodía baja por debajo del acompañamiento o donde el acompañamiento tiene notas mantenidas en el medio.
- Objetivo de aceptación propuesto: en los 8 compases del criterio de "hecho", **≤ 2 compases** con alguna nota a cambiar de voz.

### B.6 Casos límite (tests)

| Caso | Esperado |
|---|---|
| MD tocando solo acordes en bloque (homorrítmicos) | Una voz |
| MD: melodía blanca + corcheas de acorde debajo | Voz 1 melodía, voz 2 corcheas |
| MI: do2 redonda + arpegio sol2–do3–mi3 en corcheas | Voz 2 do2, voz 1 arpegio |
| MI: arpegio do2–sol2–do3–mi3 sin mantener el do2 | Una voz (aunque con pedal suene mantenido) |
| Melodía que cruza por debajo de la nota más aguda del acompañamiento | La línea superior se equivoca en ese punto: marcar dudoso |
| Legato de dedos con 40 ms de solapamiento | Una voz (paso 1) |
| Dos notas en unísono (melodía y acompañamiento tocan el mismo sol4) | Una sola tecla: una nota; se asigna a la voz 1 y, si la voz 2 necesita esa nota en su ritmo, se duplica (nota compartida, ver [notacion-mvp.md](notacion-mvp.md)) |
| Compás con voz 2 solo en el tiempo 3 | Voz 2 con silencios en el resto del compás |
| Textura de tres planos (melodía, notas mantenidas, relleno) | Dos voces + ligaduras en la voz que no cuadra |
