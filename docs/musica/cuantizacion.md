# Cuantización: de la toma MIDI al ritmo escrito

> Agente `musicologo`. Fase M2. Responde a las preguntas 1 y 2 de `producto`.
> Relacionado: [notacion-mvp.md](notacion-mvp.md) (cómo se parten las figuras), [manos-y-voces.md](manos-y-voces.md), [ortografia.md](ortografia.md).

## 1. Objetivo y principio

Convertir notas con marca de tiempo en milisegundos en notas con posición y figura dentro de compases, **minimizando la corrección manual**. Criterio musical: ante la duda, la escritura **más simple que explique lo tocado** (una pianista escribe "negra", no "corchea con puntillo ligada a fusa"). La toma en crudo se conserva siempre: cuantizar es una función pura `toma + parámetros → partitura` que se puede repetir con otros parámetros.

## 2. Entradas

**Toma en crudo** (se guarda tal cual, ver [modelo-dominio.md](modelo-dominio.md)):
- Mensajes MIDI con marca de tiempo en ms desde el inicio de la toma: note on, note off (incluido note on con velocidad 0, que equivale a note off), CC64 (pedal), y cualquier otro CC. Se descartan Active Sensing (0xFE) y reloj (0xF8).
- Si se grabó con metrónomo: tempo, compás, instante en ms del primer tiempo del primer compás grabado e índice de ese compás en la partitura.

**Parámetros de cuantización** (se guardan con la toma para poder repetir):

| Parámetro | Valor por defecto | Notas |
|---|---|---|
| `tempo` | el del arreglo | En pulsos por minuto (negra en 4/4, negra con puntillo en 6/8) |
| `timeSignature` | el del compás de destino | |
| `firstDownbeatMs` | inicio de la primera nota (libre) o el del metrónomo | El "inicio" de Ajustar pulso |
| `grid` | `semicorchea` | Rejilla más fina permitida: `corchea`, `semicorchea`, `fusa` |
| `followTempo` | activado en libre, desactivado con metrónomo | Seguimiento del pulso (sección 5) |
| `swing` | desactivado | Sección 8 |
| `keepGraceNotes` | **activado** (decisión de la autora) | Sección 6.3 |
| `latencyCompensationMs` | automática con metrónomo | Sección 4 |

## 3. Tubería (orden de los pasos)

```
1. Emparejar on/off            → notas {pitch, onMs, offMs, velocity}
2. Filtrar roces               → (opcional) descartar toques accidentales
3. Mapa de pulsos              → instante en ms de cada pulso (fijo o con seguimiento)
4. ms → posición en pulsos     → interpolación lineal entre pulsos
5. Agrupar acordes             → notas casi simultáneas = un ataque
6. Detectar adornos            → marcarlos (por defecto se escriben como notas normales)
7. Cuantizar ataques           → rejilla adaptativa por pulso
8. Repartir manos              → manos-y-voces.md
9. Separar voces               → manos-y-voces.md
10. Cuantizar finales          → por voz, con absorción de legato
11. Partir en compases y figuras, ligar, rellenar silencios → notacion-mvp.md
12. Ortografía                 → ortografia.md
```

El orden importa: las duraciones (paso 10) dependen de la voz ("hasta el siguiente ataque **de la misma voz**"), y las voces dependen de los ataques ya cuantizados.

### 3.1 Emparejar on y off
- Cada note on abre una nota de esa altura; el siguiente note off de la misma altura la cierra.
- **Re-ataque sin soltar** (note on de una altura que ya suena, posible en algunos pianos): cierra la nota anterior en ese instante y abre otra.
- **Nota sin note off** al parar: se cierra en el instante de parar.
- La velocidad se conserva (sirve para reproducir y exportar MIDI).

### 3.2 Roces (opcional, desactivable)
Una nota con velocidad ≤ 8 **y** duración ≤ 30 ms se considera un roce y no pasa a la partitura (sigue en la toma). Umbral conservador: mejor dejar un roce que perder una nota.

## 4. Grabación con metrónomo

La rejilla es conocida: cada pulso está en `firstDownbeatMs + k · 60000/tempo`.

**Compensación de latencia.** La pianista toca alineada con el clic *que oye*, y el clic suena unos ms después de programarse (latencia de salida de audio). Además, muchos pianistas se adelantan un poco al clic. Resultado: un desfase sistemático. Regla:
- Tomar los ataques que caen a menos de 1/4 de pulso de un pulso. Calcular la **mediana** de su desvío con signo.
- Si |mediana| > 10 ms, restar ese valor a todos los ataques (limitado a ±120 ms).
- Mejor aún, una calibración única en Ajustes ("toca 8 veces con el clic"). **[arquitecto]** ¿Se puede conocer la latencia de salida del clic (por ejemplo, `outputLatency` del contexto de audio) para restarla de forma fija?

**Escritura compás a compás durante la toma.** El compás *m* se cuantiza y se pinta cuando el tiempo de la toma supera el final de *m* más un margen (una unidad de rejilla + 100 ms), porque una nota del primer tiempo de *m+1* tocada con adelanto todavía puede llegar. Las notas que siguen sonando al final de *m* se escriben hasta la barra con ligadura "pendiente", que se resuelve con el compás siguiente.

**Al parar:** se repite la cuantización de toda la toma (manos y voces con contexto completo). Puede cambiar algún detalle respecto a lo visto en directo; es esperable y mejora el resultado.

## 5. Grabación libre y Ajustar pulso

### 5.1 Qué fija la autora
Solo **tempo, compás e inicio** (decisión de producto). Propuestas para que fijarlos sea rápido y preciso:

1. **Inicio:** por defecto, el ataque del primer acorde. La rejilla se arrastra y el inicio "se imanta" a los ataques cercanos. Si las primeras notas son una **anacrusa**, la autora pone el inicio en el primer tiempo fuerte real y lo anterior va al compás previo (ver 9.1).
2. **Tempo**, tres formas:
   - Escribir el número (por defecto, el del arreglo).
   - **Dos anclas (incluido en Ajustar pulso, validado por la autora el 2026-12-04):** marcar además "esta nota es el primer tiempo del compás N". Tempo = `(t_N − t_1) / ((N − 1) · pulsosPorCompás)`. Así el tempo medio de la toma queda exacto aunque haya fluctuado. No es un mapa de tempo: sigue habiendo un único tempo.
   - **Estimar** (deseable): histograma de intervalos entre ataques o autocorrelación de la serie de ataques en el rango 50–200 ppm; se ofrecen el candidato más cercano al tempo del arreglo y sus "octavas" (×2, ÷2), porque la confusión entre 70 y 140 es la habitual.
3. **Compás:** por defecto, el del compás de destino.

### 5.2 Seguimiento del pulso (`followTempo`)

Con una rejilla fija, un 3 % de diferencia de tempo a 90 ppm acumula unos 20 ms por pulso: **en 8 compases de 4/4 la rejilla va un pulso entero desplazada**. Tocando libre, la deriva es lo normal, así que con solo tempo e inicio la cuantización fallaría a partir del tercer o cuarto compás.

Propuesta: un **seguidor de pulso interno**, no editable (no es un mapa de tempo; la partitura sale con un solo tempo). Algoritmo de corrección de fase y periodo:

```
estado: siguientePulsoMs = firstDownbeatMs, periodo P = 60000/tempo
para cada pulso k:
  esperado = siguientePulsoMs
  ataques candidatos = agrupaciones de ataques a menos de 0,25·P de "esperado"
  si hay candidato:
     elegir el de mayor "peso" (peso = nº de notas + 2 si contiene la nota más grave
       sonando + 1 si cae en tiempo fuerte del compás)
     e = ataque − esperado
     pulsoReal[k] = esperado + α·e          (α = 0,5)
     P = P + β·e                             (β = 0,15)
     P = limitar(P, 0,8·P0, 1,25·P0)         (P0 = periodo fijado por la autora)
  si no: pulsoReal[k] = esperado            (se extrapola)
  siguientePulsoMs = pulsoReal[k] + P
```

- Los ataques se convierten a posición en pulsos interpolando linealmente entre `pulsoReal[k]` y `pulsoReal[k+1]`.
- La vista previa de Ajustar pulso dibuja la rejilla **ya deformada** sobre el piano roll: la autora ve si el seguidor se ha perdido.
- Un interruptor "Seguir mi pulso" permite desactivarlo si toca muy a tempo o si se pierde. **Activado por defecto en grabación libre** (validado por la autora el 2026-12-04).

**Calderones y paradas** (caso límite): si pasan más de 2 pulsos sin ataques y el siguiente ataque cae lejos de cualquier pulso esperado (|e| > 0,35·P), el seguidor **se reengancha**: coloca ese ataque en el pulso más cercano y mantiene el periodo. El calderón queda escrito como notas largas o silencios de más; la autora lo corrige.

**Ritardando final:** el seguidor lo sigue hasta el 80 % del tempo; más lento, la rejilla se adelanta y aparecen figuras más largas de la cuenta. Aceptable.

### 5.3 Vista previa
Cada cambio de parámetro vuelve a ejecutar la tubería completa. Una toma de 8–32 compases tiene del orden de cientos a pocos miles de notas. **[arquitecto]** Confirmar que el cálculo cabe en ~50 ms para que el arrastre de la rejilla sea fluido (si no, cuantizar con retardo al soltar el ratón).

## 6. Ataques

### 6.1 Agrupar acordes
Los pianistas no atacan los acordes a la vez: hay 10–40 ms entre notas, y la melodía suele adelantarse (*melody lead*). Si cada nota se cuantizara por separado, un acorde podría partirse entre dos puntos de rejilla.

Regla: agrupar por enlace simple los ataques separados ≤ `ventana` de su vecino, con una extensión total ≤ 2·`ventana`.
- `ventana = min(35 ms, 0,3 · unidadDeRejillaEnMs)`. A 90 ppm con semicorcheas (167 ms) da 35 ms; a 160 ppm (94 ms) da 28 ms.
- La agrupación se cuantiza como un bloque, en la posición de su **mediana**.
- **Arpegiado** (caso límite): una agrupación de ataques ascendentes cuya extensión supera la ventana pero en la que todas las notas siguen sonando juntas al final, con ≤ 60 ms entre notas consecutivas, se trata como acorde arpegiado: un solo ataque (en la posición del primer ataque si este cae a menos de 1/4 de unidad de rejilla de un punto de rejilla, si no en la de la mediana) y una marca `arpeggiated` para cuando haya signo de arpegio (F3).

### 6.2 Rejilla adaptativa por pulso
Cada pulso se cuantiza por separado con **la rejilla más simple que explique sus ataques**:

| Compás | Rejillas candidatas por pulso, de simple a compleja |
|---|---|
| Simple (2/4, 3/4, 4/4; pulso = negra) | 1 (negra) → 2 (corcheas) → 4 (semicorcheas) → 8 (fusas, solo si `grid = fusa`) |
| Compuesto (6/8, 9/8, 12/8; pulso = negra con puntillo) | 1 → 3 (corcheas) → 6 (semicorcheas) → 12 (fusas, si se permite) |
| 2/2 (pulso = blanca) | 1 → 2 (negras) → 4 (corcheas) → 8 (semicorcheas) |
| Otros (5/4, 7/8…) | Por defecto, unidad = denominador; el pulso se trata como en simple |

Algoritmo, para cada pulso con ataques:
1. Para cada rejilla candidata *g*, de simple a compleja, colocar cada ataque en el punto más cercano y medir el error máximo en fracción de pulso.
2. Aceptar la primera *g* cuyo error máximo sea ≤ `tolerancia(g)` = 0,4 × (1/g) del pulso **y** que no coloque dos ataques distintos en el mismo punto.
3. Si ninguna cumple, usar la más fina permitida y, si aun así dos ataques caen en el mismo punto, mover el posterior al punto siguiente.

Ataques que caen cerca del **final** del pulso (posición > 1 − tolerancia) pertenecen al pulso siguiente: se cuantizan al inicio de ese pulso.

Ejemplo (4/4, 90 ppm, pulso = 667 ms). Ataques en un pulso, en fracción de pulso: 0,03 · 0,48 · 0,77.
- Rejilla 2 (corcheas: 0 · 0,5): el 0,77 queda a 0,23 del 0,5 y a 0,23 del 1 → error 0,23 > 0,2 → no vale.
- Rejilla 4 (0 · 0,25 · 0,5 · 0,75): errores 0,03 · 0,02 · 0,02 → vale. Resultado: corchea, semicorchea, semicorchea (`1 · y a`).

### 6.3 Notas de adorno
Una **acciaccatura** tocada (nota muy corta pegada a la siguiente) generaría una fusa absurda y robaría tiempo a la nota principal.

Detección: una nota que **no** forma parte de un acorde y cumple
- duración ≤ min(90 ms, 0,4 · unidad de rejilla), y
- el siguiente ataque de la misma zona del teclado (a ≤ 4 semitonos) empieza ≤ min(100 ms, 0,5 · unidad de rejilla) después de su ataque, y
- ese siguiente ataque cae cerca de un punto de rejilla y ella no.

Tratamiento en el MVP (la notación de adornos es F3). **Decisión de la autora (2026-12-04): los adornos salen como notas normales y ella los corrige.**
- Por defecto (`keepGraceNotes = true`): la nota de adorno se cuantiza **como una nota más**, con la duración mínima de la rejilla (por ejemplo, semicorchea), y la nota principal conserva su ataque en el punto de rejilla. Para que no le robe el ataque a la principal, el adorno se coloca en el punto de rejilla **anterior** al de la nota principal; si ese punto ya está ocupado en su voz, se coloca en el mismo punto que la principal y forma acorde con ella (caso raro; la autora lo corrige).
- La detección se ejecuta igualmente y deja la marca `grace` en la nota. No cambia nada en el MVP, pero en la F3 permitirá ofrecer "convertir en acciaccatura".
- Con `keepGraceNotes = false` (opción avanzada, no por defecto): el adorno no se escribe (sigue en la toma) y Ajustar pulso muestra "N adornos omitidos".

### 6.4 Pasajes demasiado rápidos
Trinos, trémolos y glissandos producen más ataques que puntos de rejilla. Regla: si en un pulso hay más ataques que puntos de la rejilla más fina, el pulso se marca como **"pasaje rápido"** (aviso visual en la vista previa) y se cuantiza igualmente con la regla 6.2.3. No se intenta reconocer trinos en el MVP.

## 7. Duraciones (finales de nota)

Los finales son mucho menos precisos que los ataques: los dedos sueltan cuando pueden, sobre todo con pedal. Por eso la duración **no** se obtiene redondeando el note off, sino con estas reglas, **por voz** (después de separar manos y voces):

1. **Absorción de legato:** si entre el final de una nota (o acorde) y el siguiente ataque de su voz hay un hueco menor que `max(1 unidad de rejilla, 1/4 de pulso)`, la nota dura **hasta ese ataque**. Así una negra tocada algo *staccato* sigue siendo negra y no "corchea + silencio de corchea". (El *staccato* real se escribirá con articulación en la F3.)
2. **Hueco grande:** si el hueco es mayor, el final se cuantiza al punto de rejilla más cercano, **prefiriendo** el punto métricamente más fuerte dentro de la tolerancia (tiempo > medio tiempo > subdivisión). El resto es silencio.
3. **Solapamiento de legato:** si una nota sigue sonando menos de media unidad de rejilla después del siguiente ataque de su voz, se recorta hasta ese ataque (legato de dedos, no una segunda voz).
4. **Duración mínima:** una unidad de rejilla del pulso donde empieza.
5. **Acorde con finales distintos en la misma voz:** todas las notas toman la duración mayoritaria (en empate, la más larga). Si la diferencia es grande (≥ 1 pulso), es señal de dos voces: lo decide la separación de voces, no esta regla.
6. **Pedal:** la duración es la de la **tecla**, nunca la extendida por el pedal de resonancia (el pedal se escribirá aparte en la F3, ver [pedal.md](pedal.md)).
7. **Última nota de la toma:** si suena hasta que se para la grabación, su final se cuantiza al final del pulso en curso (no se alarga hasta el final de la toma).

## 8. Swing (deseable)

En canciones con *shuffle* o swing, las corcheas se tocan largas-cortas (aprox. 2/3 + 1/3 del pulso) pero se **escriben como corcheas iguales** con la indicación "Swing".
- Con `swing = true`, la corchea de "y" se espera en 2/3 del pulso en lugar de 1/2. Se cuantiza con la rejilla de 3 y se reescribe: posición 2/3 → posición 1/2.
- Detección para proponer el interruptor: si la mediana de la posición de los ataques "a contratiempo" está entre 0,60 y 0,72 del pulso en al menos 8 pulsos, Ajustar pulso sugiere "¿Activar swing?".

## 9. Compases, anacrusa y ligaduras

### 9.1 Anacrusa
Si hay ataques antes del inicio fijado, pertenecen al compás anterior:
- Si se graba en mitad de la partitura, van al final del compás previo (y la toma pasa a afectar a ese compás, lo que puede convertirla en borrador según H-052).
- Si se graba desde el compás 1, hace falta un compás de anacrusa. **[arquitecto]** ¿Admite el modelo un compás incompleto (anacrusa)? Si no, la alternativa del MVP es insertar un compás completo con silencios delante. Recomiendo la anacrusa real: es muy frecuente en pop (la voz entra en el "y" del 4) y MusicXML la importa así desde MuseScore.

### 9.2 Ligaduras de prolongación
Toda nota que cruza una barra de compás se parte en la barra y se une con ligadura de prolongación (`tie`). Las reglas para partir **dentro** del compás están en [notacion-mvp.md](notacion-mvp.md), sección 2. Las ligaduras se marcan **por nota**, no por acorde: en un acorde puede ligarse solo una nota.

### 9.3 Cambios de compás dentro de una toma
Un compás de 2/4 suelto dentro de una canción en 4/4 es habitual en pop. Con un solo compás para toda la toma, todo lo posterior queda desplazado 2 pulsos. En el MVP no se resuelve automáticamente: la autora corrige o graba en dos tomas. (Futuro: marcar "aquí hay un 2/4" en Ajustar pulso.)

### 9.4 Compás de destino y compás de Ajustar pulso
El compás que elige la autora en Ajustar pulso debería coincidir con el de los compases de destino. Regla propuesta:
- Si los compases de destino están vacíos o son el final de la partitura, el compás elegido se aplica a la partitura desde ese compás (es un cambio de compás normal).
- Si la toma va a ser un borrador sobre compases con notas, se usa el compás de la partitura y el selector aparece bloqueado con una explicación.

## 10. Tresillos

- La **notación** de tresillos es F3, pero el cuantizador debe nacer con la rejilla como **parámetro** (la tabla de 6.2 admite añadir "3" y "6" en compases simples sin rediseño).
- En el MVP, en compases simples, el cuantizador **evalúa también la rejilla ternaria** (es barato) y, si explica claramente mejor un pulso (error máximo binario > 0,15 y ternario < 0,08), marca ese pulso como **"posible tresillo"** en la vista previa. La partitura usa la mejor aproximación binaria. Así la autora sabe dónde mirar.
- En compases compuestos (6/8, 12/8) las corcheas en grupos de tres **no son tresillos**: son la subdivisión natural y entran en el MVP.
- **Sugerir 12/8** (validado por la autora el 2026-12-04). Las baladas en 12/8 y las de 4/4 "con tresillos" suenan igual. Regla: en compás de 4/4 (o 2/4), si **≥ 60 % de los pulsos con más de un ataque** quedan marcados como "posible tresillo" (o la rejilla ternaria explica mejor que la binaria ≥ 60 % de esos pulsos), Ajustar pulso muestra "Parece en 12/8: ¿cambiar?" (en 2/4, 6/8). Al aceptar, el compás pasa a 12/8, el tempo se mantiene (♩ = 70 pasa a ♩. = 70) y se repite la cuantización con la rejilla compuesta. Con metrónomo, la misma sugerencia aparece al parar. Nunca se cambia el compás sin confirmación.
- **Tresillos importados** (decisión de la autora, 2026-12-04): un MusicXML con tresillos los **conserva** en el MVP, aunque todavía no se puedan editar. El modelo guarda el tresillo en la duración (`tuplet`, ver [modelo-dominio.md](modelo-dominio.md)) y se dibujan y exportan. En el MVP, el grupo de tresillo se puede borrar o sustituir entero, pero no se puede crear ni modificar nota a nota (eso es F3). Un MIDI importado ya cuantizado con tresillos se trata igual (la rejilla de tresillo de la sección 11 los reconoce).

## 11. Importar MIDI

- **Tiempo:** los ticks se convierten en posiciones exactas: `posición (en redondas) = ticks / (4 · PPQ)`.
- **¿Está ya cuantizado?** Si ≥ 95 % de los ataques caen a menos de PPQ/32 ticks de la rejilla de semicorcheas (o de tresillo), el MIDI viene de un editor de partituras: se usan sus posiciones directamente (solo se cuantizan finales con las reglas de 7). Si no, es una interpretación: se ofrece Ajustar pulso (H-024 CA4) con el primer tempo del fichero como valor inicial.
- **Meta-eventos:** compás (`time signature`) → compases; tonalidad (`key signature`: número de alteraciones y modo) → armadura y modo; tempo → tempo del compás donde cae (el MVP no tiene mapa de tempo de reproducción fino: los cambios de tempo se redondean al compás más cercano).
- **Pistas y canales:** si hay exactamente dos pistas (o dos canales) con notas, se toman como mano derecha y mano izquierda (la de altura media mayor es la derecha). Si hay una, se aplica el reparto automático. Si hay más de dos, se juntan todas y se aplica el reparto automático (aviso).
- El CC64 se conserva en la toma importada (para F3).

## 12. Casos límite (resumen para tests)

| Caso | Comportamiento esperado |
|---|---|
| Acorde con 40 ms entre la nota grave y la aguda | Un solo ataque, en la mediana |
| Acorde arpegiado lento (150 ms en total) | Un solo ataque con marca `arpeggiated` |
| Melodía adelantada 25 ms al bajo en el tiempo 1 | Mismo ataque (ventana de acorde) |
| Negra tocada *staccato* (suelta a la mitad) | Negra (absorción de legato) |
| Nota mantenida con pedal, tecla soltada pronto | Duración hasta el siguiente ataque de su voz |
| Acciaccatura antes del tiempo 1 | Nota normal de duración mínima en el punto de rejilla anterior, con marca `grace` (por defecto) |
| 4/4 con tresillos en el 70 % de los pulsos | Sugerencia "Parece en 12/8: ¿cambiar?" |
| MusicXML importado con tresillos | Se conservan, se dibujan y se exportan; no se editan nota a nota |
| Tempo real 5 % más lento que el fijado, 16 compases, libre | Con seguimiento: compases correctos; sin él: rejilla desplazada desde el compás 3–4 |
| Calderón de 4 pulsos y reanudación | El seguidor se reengancha; quedan pulsos de más para corregir a mano |
| Primera nota en el "y" del 4 (anacrusa) | Va al compás anterior o a un compás de anacrusa |
| Nota sin note off al parar | Se cierra al parar; su final se cuantiza al final del pulso en curso |
| Dos ataques distintos que caen en el mismo punto de rejilla | Rejilla más fina; si no basta, el posterior pasa al punto siguiente |
| Trino de 12 notas en un pulso | Aviso "pasaje rápido"; cuantización con la rejilla más fina |
| Corcheas con swing, interruptor desactivado | Salen corchea con puntillo + semicorchea, o tresillos marcados; se sugiere activar swing |
| Grabado con metrónomo, todo 40 ms tarde | Compensación automática de latencia |
