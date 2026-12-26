# Colores musicales: manos, voces, notas y cascada

> Agente `musicologo`, 2026-12-06. Ticket SONA-5. La autora decidió sobre esta propuesta el 2026-12-06 (bloque siguiente). Ningún valor entra en `tokens.css` sin su aprobación (ADR 0014, D3 y D11). Lo que queda abierto está en "Preguntas para la autora".
> Datos: todos los contrastes y ΔE salen de [`datos-contraste-paleta.md`](../producto/datos-contraste-paleta.md). Lo que no está en esa tabla va marcado **"a verificar"** (con `scripts/palette.mjs` o el test de D9).
> Respeta los nombres de tokens de la ADR 0014 (D3, D4, D13): `hand-right`, `hand-left`, `voice-1`, `voice-2`, `note-active`, `score-*`, `key-*`, `waterfall-*`, `fx-*`.

## Decisiones de la autora (2026-12-06)

1. **Fondo de la cascada y del teclado:** escenario oscuro siempre, también en el tema claro. `waterfall-bg` = `#0A0A0A`.
2. **Manos: opción A.** MD (`hand-right`) rosa 1 `#F72585`; MI (`hand-left`) azul 8 `#4361EE`. MD rosa y MI azul, no al revés.
3. **Señales sin color:** MD con relleno sólido; MI con contorno y relleno rayado; leyenda fija "■ MD / ▨ MI"; sin rótulos dentro de las notas por defecto.
4. **Partitura sin colores de mano:** sí.
5. **Voces: V2** (en Editar se atenúa la voz que no se edita). Se hará más adelante, en el ticket [SONA-45](https://nerearuizcano.atlassian.net/browse/SONA-45).
6. **Cascada mágica: E2** (halos, humo y estela según el registro), con luz según la velocidad y humo que se queda con el pedal.
7. **Acento de la interfaz** (opción A de [`propuesta-colores.md`](../producto/propuesta-colores.md), no el violeta/cian que proponía yo): `accent` = p9 `#4895EF` en oscuro y p7 `#3F37C9` en claro. `focus-ring` = p10 `#4CC9F0` en oscuro y p6 `#3A0CA3` en claro. Etiqueta "IA" en rosa/magenta (p1 en oscuro, p2 en claro), en otras pantallas. Degradado y halos de `producto`: p10 → p8 → p3, compatible con E2.

**Consecuencias que resuelvo aquí (aprobadas por la autora el 2026-12-06: preguntas 9 y 10):**
- La MI en alto contraste ya no puede ser p9 `#4895EF`, porque es el acento en oscuro. Como en los dos temas de alto contraste la cascada va sobre `#000000` (`producto`), propongo el mismo tono para el claro y el oscuro: §1.4 y pregunta 9. La MD se queda en p1 en los dos (descarto el p2 que proponía para el claro: 3,58 sobre negro).
- La nota activa y la selección en la partitura, revisadas frente al foco y el acento: §3 y pregunta 10.

**Cómo leer los números**
- Contraste: mínimo **3:1** para notas, teclas y gráficos; **4,5:1** en alto contraste (ADR 0014, D9).
- ΔE (OKLab) entre dos colores, en visión normal / protanopía / deuteranopía / tritanopía. **< 0,10 cuesta distinguir**; < 0,05, casi iguales.
- Paleta (numeración de `estilo-visual.md`): 1 `#F72585` rosa · 2 `#B5179E` magenta · 3 `#7209B7` violeta · 4 `#560BAD` · 5 `#480CA8` · 6 `#3A0CA3` (índigos) · 7 `#3F37C9` · 8 `#4361EE` azul · 9 `#4895EF` azul claro · 10 `#4CC9F0` cian.

**Fondos que intervienen**
- Cascada: `waterfall-bg` = **`#0A0A0A` en los dos temas** (decisión 1). En los **dos temas de alto contraste**, `producto` lo fija en **`#000000`** (aviso de coordinación del 2026-12-06): en alto contraste se mide sobre negro puro.
- Teclado: las teclas son blancas y negras en cualquier tema, sobre el mismo escenario oscuro. Se mide con `#FFFFFF` (tecla blanca) y `#000000` (tecla negra).
- Partitura: `score-bg`, blanco o gris muy claro en el tema claro (`#FFFFFF` y `#F5F5F5`) y casi negro en el oscuro (`#121212`). `producto` propone `score-bg` = `surface` y `score-ink` = `text` de cada tema (a confirmar).

---

## 1. Mano derecha / mano izquierda

### 1.1 Criterio musical y convenciones

- En las apps de cascada (Synthesia y los vídeos de piano roll), lo habitual es **un color por mano con tonos muy separados**, normalmente uno frío y otro cálido o claro. No hay un estándar sobre qué mano lleva qué color. No he podido confirmar con una fuente los colores por defecto de Synthesia.
- Existe una correspondencia intuitiva y muy estable entre **agudo y claro o brillante** y **grave y oscuro o frío**. La MI vive en el grave (bajo y acordes) y la MD en el agudo (melodía). Por eso **MD = color cálido y protagonista (rosa)** y **MI = color frío (azul)**. La melodía es lo que más se mira.
- En la cascada las manos se separan casi siempre por registro, pero **no siempre**: en el registro medio (do3–sol4) se cruzan y se mezclan ([manos-y-voces.md](manos-y-voces.md), A.1). Justo ahí el color tiene que distinguirse bien. La posición ayuda, pero no basta como señal.
- En la **partitura no hay color de mano** (decisión 4): en el MVP, mano = pentagrama (sol = MD, fa = MI).

### 1.2 Opciones

**Opción A: rosa y azul, iguales en todas partes. ELEGIDA (decisión 2)**

| | MD `hand-right` | MI `hand-left` |
|---|---|---|
| Color | 1 `#F72585` | 8 `#4361EE` |
| Cascada `#0A0A0A` | 5,24 | 3,94 |
| Tecla blanca / tecla negra | 3,78 / 5,56 | 5,02 / 4,18 |

- ΔE MD–MI: **0,340 / 0,170 / 0,262 / 0,357**. Se distinguen bien en los tres daltonismos.
- Pros:
  - Pasa 3:1 en la cascada y en las dos clases de tecla: el mismo color sirve en la cascada y en el teclado y en los dos temas (H-042 CA3).
- Contras:
  - Sobre negro, el azul 8 luce menos que el rosa (3,94 frente a 5,24): la MD "pesa" un poco más. Musicalmente encaja (la melodía delante).
  - En alto contraste hay que cambiar el tono de la MI (§1.4).
  - La MI (p8) está en el degradado de `producto` (p10 → p8 → p3). No es un problema: el degradado es decorativo y no va en la cascada ni en el teclado.

**Opción B: cian y magenta, el "escenario luminoso". Descartada**

| | MD | MI |
|---|---|---|
| Color | 10 `#4CC9F0` | 2 `#B5179E` |
| Cascada oscura `#0A0A0A` / `#121212` | 10,30 / 9,74 | 3,38 / 3,19 |
| Tecla blanca / tecla negra | **1,92 ✗** / 10,92 | 5,86 / 3,58 |

- ΔE: **0,385 / 0,372 / 0,237 / 0,410**. El cian no se ve sobre la tecla blanca y ocupa el color del foco en oscuro.

**Opción C: rosa y azul claro. Descartada**

| | MD | MI |
|---|---|---|
| Color | 1 `#F72585` | 9 `#4895EF` |
| Cascada oscura `#0A0A0A` / `#121212` | 5,24 / 4,96 | 6,43 / 6,08 |
| Tecla blanca / tecla negra | 3,78 / 5,56 | **3,08 (justo)** / 6,82 |

- ΔE: **0,324 / 0,192 / 0,183 / 0,370**. Además, el 9 es ahora el acento en oscuro (decisión 7).

### 1.3 Señales sin color (obligatorias, ADR 0014 D4). ELEGIDAS (decisión 3)

| Dónde | MD | MI | Notas |
|---|---|---|---|
| Barras de la cascada | **Relleno sólido** | **Contorno de 2 px + relleno rayado** en diagonal (45°, rayas del color de la mano sobre el mismo color al 35 %) | El contorno es lo que mantiene reconocible una semicorchea corta, donde casi no caben rayas. |
| Teclado iluminado | Tecla rellena del color + **marca inferior sólida** | Tecla rellena del color + **marca inferior rayada** | La marca ocupa la franja baja de la tecla (≈ 20 % de su altura) y va siempre en tinta de alto contraste: negro en la tecla blanca, blanco en la negra. Así el estado "pulsada" se ve también sin color. |
| Leyenda | Leyenda fija en una esquina de la cascada: "■ MD" y "▨ MI" (en-GB "RH"/"LH") | | Aclara el código de relleno sin cargar cada nota. |
| Rótulo en la nota (opcional) | "D" | "I" | Solo si la barra mide al menos ≈ 14 px de alto. Ajuste "Rótulos en las notas: ninguno / mano / nombre de la nota", **por defecto ninguno**. |

- **Nomenclatura.** La ADR 0014 (D4) habla de "D"/"I" ("R"/"L"), y [terminologia.md](terminologia.md) fija las abreviaturas de mano como **MD/MI** (RH/LH). En la leyenda y en los textos, MD/MI. Dentro de una nota estrecha (solo si se activa el rótulo), una sola letra, "D"/"I" (R/L), definida en la leyenda. Ojo: la "I" mayúscula se confunde con "l" y "1" en Segoe UI (en Atkinson no).

### 1.4 Alto contraste y `forced-colors`

**Fondo.** En los dos temas de alto contraste la cascada va sobre **`#000000`** (`producto`). Como el escenario es negro en ambos, **el alto contraste claro y el oscuro usan los mismos colores de mano**.

**MD en alto contraste (los dos temas): se queda en p1 `#F72585`.** Da 5,56 sobre `#000000` ✓. Mi propuesta anterior de pasar la MD a p2 `#B5179E` en el alto contraste claro era para una cascada clara (5,38 sobre `#F5F5F5`); sobre negro el p2 da 3,58 sobre `#000000` (3,38 sobre `#0A0A0A`) ✗, así que **se descarta**. Ya no hace falta: con escenario oscuro, el rosa pasa en los dos temas.

**El problema de la MI.** En alto contraste las notas piden 4,5:1. La MI (p8) da 4,18 sobre `#000000` (3,94 sobre `#0A0A0A`). Yo proponía pasarla a p9 `#4895EF` (6,82 sobre negro), pero p9 es ahora el acento en oscuro, y `producto` pide que una mano no use el color exacto del foco ni de la selección. En la paleta, sobre `#000000`, solo pasan 4,5:1 el 1 (5,56, es la MD), el 9 (6,82, el acento en oscuro) y el 10 (10,92, el foco en oscuro). **No queda ningún tono de la paleta libre.**

**Alternativas para la MI en alto contraste (claro y oscuro)**

| | Tono | Contraste sobre `#000000` | Pros | Contras |
|---|---|---|---|---|
| **M1. p8 aclarado (recomendada)** | Un paso algo más claro de `#4361EE` en la escala OKLCH de `scripts/palette.mjs` (mismo tono y croma), con luminancia relativa entre **0,175 y 0,183**. Valor exacto **a verificar** | ≥ 4,5:1 (cálculo mío a partir de la tabla: p8 da 4,18 sobre negro, luminancia ≈ 0,159; hace falta ≥ 0,175). **A verificar** | La MI conserva su tono: quien pasa a alto contraste ve "el mismo azul, un poco más luminoso". En esa franja de luminancia pasaría **4,5:1 también sobre la tecla blanca y la negra** (≈ 4,5–4,6 en las tres; cálculo mío, **a verificar**), así que un mismo valor sirve para cascada y teclado. Lo permite la ADR 0014 (D11, "valores calculados" de la escala de claridad, sin salir de la paleta). Queda entre p8 y p9: no es ni el acento ni el foco | Margen muy estrecho (0,175–0,183): si `palette.mjs` no da un paso dentro, se elige el que pase sobre negro y la tecla blanca se apoya en la marca en tinta. ΔE con el acento p9, menor que el de p8–p9 (0,132): **a verificar**. ΔE con la MD **a verificar** (p8 da 0,340, debería estar en ese entorno) |
| M2. Mantener p8 `#4361EE` | 4,18 ✗ | Cero cambios de color; se queda cerca | No pasa el 4,5:1 de D9. Solo valdría si la ADR acepta que, en la cascada, la señal que se mide sea el contorno de 3 px, y eso es cambiar la ADR |
| M3. p9 `#4895EF` igualmente | 6,82 | Dato ya en la tabla; dentro de la cascada no hay acento en alto contraste (halos y degradados valen `none`, D11) | En oscuro sería exactamente el color del acento: los controles de reproducción (en acento) se leerían como "MI". Contradice la regla de `producto`. Sobre la tecla blanca, 3,08 ✗ |

**Decisión de la autora (2026-12-06): M1 con `#4868F5`**, el mismo en alto contraste claro y oscuro (p8 aclarado en OKLCH con el mismo tono; luminancia 0,179). Calculado: 4,57:1 sobre negro y sobre la tecla negra, 4,59:1 sobre la tecla blanca. ΔE con la MD p1: 0,336 / 0,178 / 0,257 / 0,357; con el acento p9: 0,115 / 0,113 / 0,099 / 0,090 (aceptado: el acento no entra en el escenario, ADR 0014 U6).

**Por qué M1 no choca con el acento en la práctica.** En alto contraste no hay halos, degradados ni efectos (D11 y D13), así que dentro de la cascada solo están las barras de las manos y la leyenda. El acento aparece en los controles de alrededor, que son botones con texto e icono, no barras. Aunque el ΔE entre la MI aclarada y el acento quede algo por debajo de 0,10, nunca hay que distinguirlos por color en el mismo objeto. Y la MI lleva además su contorno y sus rayas.

**Tabla de alto contraste actualizada**

| Modo | MD | MI | Contraste | ΔE (n / p / d / t) |
|---|---|---|---|---|
| Alto contraste claro y oscuro (cascada `#000000`) | 1 `#F72585` | **`#4868F5`** (p8 aclarado, M1, decidido) | 5,56 / 4,57 | 0,336 / 0,178 / 0,257 / 0,357 |
| `forced-colors` | `CanvasText` | `CanvasText` | Del sistema | Las distingue solo el relleno (ADR 0014 D5) |

- La antigua fila "cascada clara en alto contraste" (MD p2 `#B5179E`) **queda descartada**: sobre el escenario negro da 3,58 ✗, y el rosa p1 ya pasa.
- En alto contraste, el contorno de la MI pasa a 3 px y las rayas se ensanchan.
- **Teclado (para `arquitecto` y `front`).** La MD p1 da 3,78 sobre la tecla blanca ✗ (5,56 sobre la negra ✓), así que en alto contraste ningún par de manos pasa 4,5:1 en todas las teclas. Mantengo la propuesta: la tecla pulsada se reconoce por la **marca inferior en tinta** (21:1) y el relleno de color es solo un apoyo. El test de D9 debe medir la marca, no el relleno (pregunta 7). La MI `#4868F5` sí pasa también en el relleno: 4,59 sobre la tecla blanca y 4,57 sobre la negra.

### 1.5 Casos límite

- **Notas sin mano asignada** (antes del reparto, p. ej. en el piano roll de Ajustar pulso, H-045): gris neutro sin tono y sin relleno de mano. **No hay token** para esto en la lista cerrada de D3: se usa `text-muted` o se crea `hand-none` (pregunta 7, a `arquitecto`).
  > **Decisión de la autora (2026-12-26, SONA-67).** Lo que se toca en directo ya no va en gris: usa los colores de los halos, mezclados de forma continua del grave (morado) al agudo (cian). Como los morados no llegan a 3:1 sobre el escenario, la barra lleva un borde claro (1 px; 2 px en alto contraste) y la tecla, su marca en tinta. El agudo se acerca al azul de la MI, pero la MI se distingue por sus rayas. Código: `piano/keyColor.ts`.
- **Reparto en directo que cambia al parar** ([manos-y-voces.md](manos-y-voces.md), A.3): la nota cambia de color y de relleno al repintar. No se anima el cambio, para no llamar la atención sobre algo que es normal.
- **Reparto dudoso** (A.2, deseable): en Editar, contorno punteado y un "?" pequeño con el color `warning`, nunca solo con color.
- **Cruce de manos** (la MI por encima de la MD): cada barra mantiene su color y su relleno; no hay caso especial.
- **Misma tecla pulsada por las dos manos en momentos que se solapan** (raro: nota repetida pasando de una mano a otra): la tecla muestra la mano del **último ataque**.

---

## 2. Voz 1 / voz 2 en la partitura (VexFlow)

La **dirección de las plicas ya distingue las voces** (voz 1 arriba, voz 2 abajo; [notacion-mvp.md](notacion-mvp.md) §3), igual que en cualquier partitura impresa. El color solo puede ser un apoyo.

| Opción | Qué se ve | Pros | Contras |
|---|---|---|---|
| V1. Todo en tinta (`voice-1` = `voice-2` = `score-ink`) | Partitura normal, como impresa | Cero ruido; es lo que se exporta y se imprime | En Editar cuesta ver qué voz se está editando cuando las dos se cruzan |
| **V2. Tinta y, en Editar, la voz no activa atenuada. ELEGIDA (decisión 5, ticket [SONA-45](https://nerearuizcano.atlassian.net/browse/SONA-45))** | En Editar, la voz elegida en el selector va en tinta y la otra en gris (≥ 3:1 sobre `score-bg`, a verificar) | Sin tono, así que no se confunde con las manos ni con el acento; es la solución de Finale con sus capas | Necesita un token de tinta atenuada que no está en D3 (pregunta 7) |
| V3. Color por voz en Editar | Voz 1 y voz 2 en dos colores de la paleta | Muy visible | Recuerda a los colores de mano y, ahora, al acento y al foco; el alto contraste falla en oscuro |

Fuera de Editar, V1. Siempre se mantienen el selector de voz con texto y la voz activa en la barra de estado (ADR 0014, D4).

Casos límite:
- **Nota compartida** (unísono, una cabeza con dos plicas): va en tinta aunque una de sus voces esté atenuada.
- **Silencios de la voz 2:** se atenúan con su voz.
- **Compás de una sola voz:** no se atenúa nada.

---

## 3. Nota activa, seleccionada, correcta o errónea

| Estado | Dónde | Color (propuesta) | Señal sin color |
|---|---|---|---|
| **Nota activa** (`note-active`): suena en la reproducción | Partitura | Claro: 3 `#7209B7` (8,61 sobre `#FFFFFF`, 7,90 sobre `#F5F5F5`). Oscuro: 10 `#4CC9F0` (9,74 sobre `#121212`). Sin cambios respecto a mi propuesta. Pasan 4,5:1 en alto contraste. | La línea del cursor (`score-cursor`) en la posición. El color solo refuerza. |
| Nota activa | Cascada | Al llegar a la tecla, la barra se aclara hacia el blanco (mezcla, sin cambiar de tono) | La tecla iluminada con su marca inferior (§1.3) |
| **Seleccionada** | Partitura (Editar) | **Ajuste:** caja `score-selection` (el acento mezclado con `score-bg`: p9 en oscuro, p7 en claro, como la `selection` de `producto`). **Las cabezas se quedan en tinta**, ya no en el color del acento. | La caja de fondo (ADR 0014 D4) y el anuncio en `aria-live` |
| **Correcta / errónea al tocar** | — | **Fuera del MVP**: la "práctica guiada" está en Investigación ([mvp.md](../producto/mvp.md)). | — |

**Revisión de la nota activa frente al foco y el acento (decisión 7)**
- **Oscuro: la nota activa (p10) coincide con el foco (p10).** Lo dejo así. Son señales de forma distinta: el foco es un `outline` de 2 o 3 px separado 2 px del objeto, y la nota activa rellena la cabeza y va con el cursor. Además significan casi lo mismo ("aquí estás"). Si una nota tiene el foco y suena a la vez, se ve una cabeza cian rodeada por un anillo cian, y se entiende. Frente al acento (p9), ΔE p9–p10 = 0,144 / 0,147 / 0,144 / 0,121: se distinguen.
- **Claro: la nota activa (p3) choca con el acento (p7) en deuteranopía.** ΔE p3–p7 = 0,109 / 0,042 / **0,029** / 0,118: para una persona deuteranópica, una cabeza "activa" y una cabeza "seleccionada" en p7 serían casi iguales. Frente al foco (p6): 0,119 / 0,049 / 0,070 / 0,128. Con el foco no importa, porque es un anillo y no un relleno.
- **Ajuste mínimo:** no cambiar ningún color y **no pintar las cabezas seleccionadas con el acento**. La selección se ve por la caja de fondo y las cabezas siguen en tinta. Así, el único estado que colorea cabezas en la partitura es la nota activa, y deja de haber dos rellenos parecidos. Lo aplico en los dos temas para que la regla sea una sola (pregunta 10).
- **A verificar:** el ΔE entre `note-active` y `score-ink` (negro o blanco), y el contraste de las cabezas en tinta sobre la caja `score-selection` (≥ 4,5:1 en alto contraste). La señal principal de la nota activa sigue siendo el cursor.

**Para cuando llegue la práctica guiada** (pauta, no propuesta cerrada):
- Nunca rojo contra verde.
- **Nota acertada:** se rellena con el color de su mano, sin más marca.
- **Nota errónea:** solo contorno, con una "×" pequeña y desplazada a la tecla que se tocó, en el color `danger`.
- **Nota que faltó:** contorno punteado.
- Atención: en tritanopía el rosa de la MD se ve como rojo puro (`#FF0054`), así que un error "en rojo" se confundiría con la MD. Por eso la forma tiene que decirlo todo.

---

## 4. Cascada mágica: cómo usar la paleta completa

**Regla de base:** la información (qué nota, qué mano, cuándo) ya está en la cascada simple (ADR 0014, D13). En la mágica, **el cuerpo de la barra conserva el color y el relleno de su mano**. Los efectos se pintan alrededor y nunca sustituyen a la barra.

### 4.1 Opciones para los resplandores, el humo y las estelas

| Opción | Qué hace | Pros | Contras |
|---|---|---|---|
| E1. Por mano | El halo y el humo, del color de cada mano | Coherente con la simple | El rosa no puede usarse en halos grandes (D13); solo usa 2 o 3 colores de la paleta |
| **E2. Por registro, de grave a agudo. ELEGIDA (decisión 6)** | El color del halo, el humo y la estela depende de la altura: grave = violeta e índigo oscuros, agudo = azul claro y cian | Usa la paleta entera; recoge la intuición "grave = oscuro, agudo = brillante"; es el mismo recorrido que el degradado de `producto` (p10 → p8 → p3), leído de agudo a grave | El color del halo no dice la mano (no tiene por qué: lo dice la barra) |
| E3. Un solo color | Todo en cian | Muy sobrio | Desaprovecha la paleta |

**Fórmula de E2** (tokens `--sona-fx-glow-1` … `--sona-fx-glow-8` = paleta 3 a 10):
`glow = fxGlow[round((midi − 21) / 87 × 7)]`, para la0 (21) a do8 (108).

| Registro aproximado | Color |
|---|---|
| la0–si1 | 3 `#7209B7` |
| do2–sol2 | 4 `#560BAD` |
| la2–mi3 | 5 `#480CA8` |
| fa3–do4 | 6 `#3A0CA3` |
| re4–la4 | 7 `#3F37C9` |
| si4–fa5 | 8 `#4361EE` |
| sol5–mi6 | 9 `#4895EF` |
| fa6–do8 | 10 `#4CC9F0` |

- Los índigos sobre negro casi no se ven con la mezcla aditiva (`lighter`), así que el grave queda como un humo profundo y el agudo brilla. Es lo que se busca, porque los halos no transmiten información.
- Que los halos usen p9 y p10 (acento y foco en oscuro) no es un conflicto: son decorativos, no hay controles dentro de la cascada y en alto contraste desaparecen.
- El rosa y el magenta (1 y 2) no están en los halos (D13). El rosa aparece en el **filo luminoso** de las barras de la MD: un borde de 2 a 4 px, el color de la mano a baja opacidad, que es un "detalle pequeño".

### 4.2 Otros elementos (decisión 6: velocidad y pedal, sí)

- **Chispas** (`--sona-fx-spark`): un solo color, el cian 10 o el cian mezclado con blanco (a verificar). Una chispa por mano necesitaría dos tokens, y eso es un cambio en la ADR.
- **Intensidad según la velocidad MIDI:** forte = más luz. Tamaño y opacidad del halo proporcionales a `velocity/127`, con un tope (`--sona-fx-intensity`). Así se "ve" la dinámica.
- **Pedal:** mientras el pedal de resonancia mantiene la nota, la barra ya ha terminado (termina al soltar la tecla, que es lo que hizo la mano), pero su humo **se queda flotando** y se desvanece al soltar el pedal. Da una pista visual del pedal sin añadir información obligatoria.
- **Estela:** la barra sube dejando una estela corta con la opacidad decreciente, en el color del registro.

### 4.3 Seguridad (destellos), además de D13

- Las chispas y los halos solo aparecen junto a la tecla. **Nunca se ilumina el fondo** de la cascada.
- **Ataque y caída suaves**, de 150 ms o más.
- **Notas repetidas** en la misma tecla (trinos, trémolos): su halo se **funde** en uno sostenido.
- El tope de intensidad evita que un acorde ff a dos manos encienda de golpe una zona grande. Se comprueba con la toma de prueba de 10 notas por segundo (D13) y con un acorde de 10 notas en ff.
- Con el **pedal**, el humo acumulado de muchas notas también respeta el tope: se suma con saturación, no sin límite.
- **Movimiento reducido o alto contraste:** se vuelve a la cascada simple (D13).

### 4.4 Tema claro

Decidido (decisión 1): **la cascada y el teclado son siempre un escenario oscuro** (`#0A0A0A`), también en el tema claro, con sus propios tokens (`waterfall-bg`, `fx-backdrop`). Los efectos aditivos funcionan igual en los dos temas.

---

## 5. Colores de la interfaz y relación con los musicales

Decidido por la autora (decisión 7, opción A de [`propuesta-colores.md`](../producto/propuesta-colores.md)):

| Papel | Tema claro | Tema oscuro | Relación con los colores musicales |
|---|---|---|---|
| `accent` (botón principal, enlaces, selección) | p7 `#3F37C9` | p9 `#4895EF` | Distinto de las dos manos. En oscuro, ΔE con la MI (p8): 0,132 / 0,127 / 0,113 / 0,109; con la MD: 0,324 / 0,192 / 0,183 / 0,370. Obliga a cambiar mi propuesta de MI en alto contraste (§1.4) |
| `focus-ring` | p6 `#3A0CA3` | p10 `#4CC9F0` | En oscuro coincide con `note-active` (p10): aceptado, por la forma distinta (§3). ΔE p10–MI: 0,276 / 0,274 / 0,256 / 0,230 |
| `note-active` | p3 `#7209B7` | p10 `#4CC9F0` | Sin cambios. Las cabezas seleccionadas dejan de ir en acento (§3) |
| `score-selection` | Caja: p7 mezclado con `score-bg` | Caja: p9 mezclado con `score-bg` | Proporción a verificar con `producto` (su `selection` usa ~12 % en claro y ~20 % en oscuro) |
| `provenance-ai` (etiqueta "IA") | p2 `#B5179E` | p1 `#F72585` | En oscuro es el color de la MD, pero vive en otras pantallas (la ficha), no junto a la cascada. Si algún día aparece en la pantalla de la cascada, lleva icono y texto, así que no se confunde con una nota |
| Degradado y halos de `producto` | p10 → p8 → p3 | p10 → p8 → p3 | Mismo recorrido que E2. Decorativos: no van en la cascada simple ni en alto contraste |

- **Regla para `front`:** dentro de la cascada y del teclado no se pinta nada en el color del acento ni del foco salvo el anillo de foco de un control. Los colores que transmiten información ahí son solo los de las manos.
- Los estados (`danger`, `warning`, `success`) son rojo, ámbar y verde convencionales, fuera de la paleta. Ojo: el `danger` rojo y el rosa de la MD se parecen en tritanopía. En la cascada no hay estados de error en el MVP, así que no hay choque. Se revisará con la práctica guiada (§3).

---

## Preguntas para la autora

1. ~~¿La cascada y el teclado se ven siempre sobre un fondo oscuro?~~ **Respondida:** sí, `#0A0A0A` en los dos temas.
2. ~~Colores de las manos~~ **Respondida:** A, MD rosa `#F72585` y MI azul `#4361EE`.
3. ~~Señal sin color de cada mano~~ **Respondida:** MD sólida, MI contorno y rayas, leyenda fija "■ MD / ▨ MI", sin rótulos por defecto.
4. ~~Partitura sin colores de mano~~ **Respondida:** sí.
5. ~~Voces~~ **Respondida:** V2, en el ticket SONA-45.
6. ~~Cascada mágica~~ **Respondida:** E2, con luz según la velocidad y humo que se queda con el pedal.
7. **Para `arquitecto` (no hace falta que respondas tú):**
   - Tokens que faltan en la lista cerrada de D3: un gris para las notas sin mano (`hand-none`) y uno de tinta atenuada para V2 (SONA-45).
   - En alto contraste, el test de D9 sobre el teclado debería medir la marca inferior de la tecla pulsada, porque la MD (p1) da 3,78 sobre la tecla blanca y ningún par de manos pasa 4,5:1 en todas las teclas.
   - Confirmar que un "valor calculado" de la escala OKLCH de p8 (pregunta 9) es válido para un token de mano (D11 lo permite para "todo lo que el test de contraste debe comprobar").
   *Recomendación:* que lo recoja la ADR 0014 o `docs/accesibilidad.md`.
8. ~~Acento de la interfaz~~ **Respondida:** opción A de `producto` (p9 en oscuro, p7 en claro; foco p10 / p6).
9. **Respondida (2026-12-06): sí, p8 aclarado `#4868F5`.** **MI en alto contraste (claro y oscuro, cascada sobre `#000000`):** como p9 es ahora el acento, ¿la MI pasa a un azul p8 un poco más claro (mismo tono, calculado con `palette.mjs`, ≥ 4,5:1 sobre negro), o prefieres otra salida (p9 aunque coincida con el acento, o mantener p8 y cambiar la regla de D9)? La MD se queda en rosa p1 en los dos. *Recomendación: el p8 aclarado*, el mismo en los dos temas. Es la misma MI que conoces, solo un poco más luminosa.
10. **Respondida (2026-12-06): sí.** **Selección en la partitura:** para que la nota activa y la seleccionada no se confundan (en claro, p3 y p7 son casi iguales con deuteranopía), ¿te parece bien que la selección se marque solo con la caja de fondo y las cabezas sigan en negro, sin pintarlas del color del acento? *Recomendación: sí.*
