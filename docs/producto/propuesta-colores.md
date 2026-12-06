# Colores de la interfaz (decididos por la autora)

> **Decisión de la autora (2026-12-06).** Estado: **decidida**. La autora acepta **todas las recomendaciones** de las preguntas 1 a 17 (ver la sección final ["Decisiones"](#decisiones)). En concreto:
> - **Acento (pregunta 5): opción A**, elegida expresamente: p9 `#4895EF` en oscuro y p7 `#3F37C9` en claro, aunque `musicologo` sugería evitar los azules de las manos.
> - **Fondo de la cascada (pregunta 17): A1**, escenario oscuro siempre, `#0A0A0A` (`#000000` en alto contraste).
> - De [`colores-musicales.md`](../musica/colores-musicales.md) (detalle allí): manos **A** (MD rosa `#F72585`, MI azul `#4361EE`); señales sin color recomendadas (MD relleno sólido, MI contorno y rayas, leyenda fija "■ MD / ▨ MI", sin rótulos en las notas por defecto); partitura sin colores de mano; voces **V2** (a futuro, SONA-45); cascada mágica **E2** (halos por registro), con luz según la velocidad y humo que se queda con el pedal.
> - **Consecuencia del acento A:** el azul del acento está cerca del azul de la MI (`#4361EE`): ΔE 0,132 con p9 (oscuro) y 0,107 con p7 (claro), y 0,092 entre p7 y la MI en deuteranopía (OKLab; < 0,10 cuesta distinguir; datos de [`datos-contraste-paleta.md`](datos-contraste-paleta.md)). **Se acepta** porque las manos solo aparecen en la cascada y el teclado (la partitura no lleva color de mano) y siempre llevan señales sin color (relleno, contorno y rayas, marca en la tecla, leyenda). En alto contraste oscuro, p9 deja de ser color de la MI (lo era en la propuesta de `musicologo`); la autora eligió `#4868F5` (p8 aclarado) para la MI en los dos altos contrastes.
> - Pendiente: los valores marcados "a verificar" se confirman con `scripts/palette.mjs` y el test de contraste (D9) antes de pasar a `tokens.css`; los ajustes finos (grises teñidos, estados, resplandor del fondo general) se prueban en la página de muestra.
>
> Lo que sigue es la propuesta original, que se conserva como justificación. Resumen por rol en [`estilo-visual.md`](estilo-visual.md#colores-por-rol-decididos).

> Documento de `producto`, 2026-12-06. Ticket SONA-5. La paleta y el estilo los decide la autora ([`estilo-visual.md`](estilo-visual.md)); aquí están las opciones por papel, con pros, contras y la recomendación marcada (aceptada). Lo elegido se pasa a `tokens.css` (ADR 0014, D3 y D11) y lo valida el test de contraste (D9).
>
> - Los contrastes salen de [`datos-contraste-paleta.md`](datos-contraste-paleta.md). **"a verificar"** = el color no está en esa tabla (grises de texto y borde, rojos, ámbares, verdes, variantes más claras u oscuras); el valor es orientativo y lo confirman `scripts/palette.mjs` y el test de D9 antes de darlo por bueno.
> - `pN` = `--sona-palette-N` (tu color número N). Recordatorio: p1 `#F72585`, p2 `#B5179E`, p3 `#7209B7`, p4 `#560BAD`, p5 `#480CA8`, p6 `#3A0CA3`, p7 `#3F37C9`, p8 `#4361EE`, p9 `#4895EF`, p10 `#4CC9F0`.
> - Umbrales: texto 4,5:1; controles, bordes de control, foco y gráficos 3:1. En alto contraste: texto 7:1; controles y foco 4,5:1.
> - No incluye manos, voces ni partitura: los propone `musicologo` (ver sección 9).

---

## Resumen de la recomendación (aceptada)

| Papel | Oscuro | Claro | Oscuro AC | Claro AC |
|---|---|---|---|---|
| Fondo (`bg`) | `#0A0A0A` | `#F5F5F5` | `#000000` | `#FFFFFF` |
| Superficie / elevada | `#121212` / `#18181B` | `#FFFFFF` / `#FFFFFF` + sombra | `#0A0A0A` / `#121212` + borde | `#FFFFFF` / `#FFFFFF` + borde |
| Acento | p9 azul | p7 índigo | p10 cian | p7 índigo |
| Texto sobre acento | `#000000` | `#FFFFFF` | `#000000` | `#FFFFFF` |
| Foco | p10 cian | p6 violeta oscuro | `#FFFFFF` | p6 violeta oscuro |
| Estados | rojo, ámbar, verde claros; info p10 | rojo, ámbar, verde oscuros; info p7 | más claros (≥ 7:1) | más oscuros (≥ 7:1) |
| "IA, por verificar" | p1 rosa | p2 magenta | texto + borde | p3 morado |
| "Editado por mí" | p10 cian | p7 índigo | p10 cian | p7 índigo |
| Fuente con nombre | texto secundario | texto secundario | texto secundario | texto secundario |
| Fondo de la cascada | oscuro | **oscuro también** (escenario) | `#000000` | `#000000` |

La idea de fondo: **en oscuro, la paleta brilla por el lado claro (p9, p10, p1); en claro, por el lado oscuro (p6, p7, p2)**. El acento es azul en los dos temas (p9 ↔ p7), que es el tono más parecido entre ambos lados de tu paleta, y el rosa queda para la IA y los efectos de luz.

---

## 1. Fondos, superficies, texto y bordes

### 1.1 Tema oscuro

**Fondos y superficies.** Tres escalones de "casi negro". Cuanto más negro el fondo, más lucen los efectos de luz, pero con `#000000` no queda sitio para que las superficies se separen con sombras (en oscuro las sombras apenas se ven).

| Opción | `bg` | `surface` | `surface-raised` | `surface-sunken` | Pros | Contras |
|---|---|---|---|---|---|---|
| A | `#000000` | `#0A0A0A` | `#121212` | `#000000` | Negro puro, máximo brillo de los efectos | Escalones muy juntos; el negro puro cansa más con mucho texto y hace "halo" en pantallas OLED |
| **B (recomendada)** | `#0A0A0A` | `#121212` | `#18181B` | `#000000` | Casi negro como pediste; tres escalones que se distinguen; deja `#000000` para zonas hundidas (campos) y para el alto contraste | Algo menos de "negro absoluto" |
| C | `#121212` | `#18181B` | `#1F1F23` (a verificar) | `#0A0A0A` | El estándar de Material; más suave | Ya parece gris oscuro, no negro; menos contraste para p1 (4,96) |

Contraste de los colores de acento y foco sobre cada fondo de B (de la tabla): p9 6,43 / 6,08 / 5,75; p10 10,30 / 9,74 / 9,21; p1 5,24 / 4,96 / 4,69 (`#0A0A0A` / `#121212` / `#18181B`). Todos pasan 4,5 en los tres.

**Texto y bordes** (todos a verificar; los grises no están en la tabla de datos):

| Token | Recomendada | Alternativas | Contraste exigido | Nota |
|---|---|---|---|---|
| `text` | `#EDEDED` | `#FFFFFF`; `#FAFAFA` | ≥ 4,5 sobre `#18181B` (holgado, previsiblemente > 14) | Un blanco algo apagado deslumbra menos sobre casi negro; el blanco puro se reserva para el alto contraste |
| `text-muted` | `#A1A1AA` | `#8E8E96` (más discreto, peligra el 4,5 en `#18181B`) | ≥ 4,5 sobre `#18181B` | Para fuentes, fechas, ayudas |
| `border` (decorativo) | `#27272A` | `#1F1F23` | Ninguno (decorativo) | Separa tarjetas sin pesar: "bordes finos" |
| `border-control` | `#71717A` | `#52525B` (justo en el límite) | ≥ 3 sobre `#0A0A0A`, `#121212` y `#18181B` | Límite de campos, casillas, selectores |

**Grises puros o teñidos.** Opción A (recomendada): grises neutros, como arriba; los fondos ya tienen datos medidos. Opción B: grises con un toque mínimo de violeta (tono de p6, croma muy bajo), que casan más con la paleta; todos a verificar. Propongo empezar con A y probar B en la página de muestra.

### 1.2 Tema claro

| Opción | `bg` | `surface` | `surface-raised` | `surface-sunken` | Pros | Contras |
|---|---|---|---|---|---|---|
| **A (recomendada)** | `#F5F5F5` | `#FFFFFF` | `#FFFFFF` + sombra sutil | `#EDEDED` | Tarjetas blancas sobre gris claro: se separan con sombras sutiles sin bordes gruesos, como pediste | El acento debe aguantar hasta `#EDEDED` (p7 6,90, pasa) |
| B | `#FFFFFF` | `#FAFAFA` | `#FFFFFF` + sombra | `#F5F5F5` | Blanco puro, muy limpio | Las superficies casi no se distinguen del fondo; más dependencia de los bordes |
| C | `#FAFAFA` | `#FFFFFF` | `#FFFFFF` + sombra | `#F5F5F5` | Intermedio, más "blanco" que A | Separación entre fondo y tarjeta muy leve |

Contraste del acento recomendado (p7) sobre `#FFFFFF` / `#FAFAFA` / `#F5F5F5` / `#EDEDED`: 8,07 / 7,73 / 7,40 / 6,90.

| Token | Recomendada | Alternativas | Contraste exigido | Nota |
|---|---|---|---|---|
| `text` | `#18181B` | `#0A0A0A`; `#000000` | ≥ 4,5 sobre `#EDEDED` (holgado; a verificar) | Casi negro, a juego con el fondo oscuro |
| `text-muted` | `#52525B` | `#71717A` (peligra el 4,5 sobre `#EDEDED`) | ≥ 4,5 sobre `#EDEDED` | — |
| `border` | `#E4E4E7` | `#D4D4D8` | Ninguno | — |
| `border-control` | `#8A8A93` | `#71717A` | ≥ 3 sobre `#FFFFFF`, `#F5F5F5` y `#EDEDED` | — |

---

## 2. Acento (botón principal, enlaces, selección)

Restricción de la tabla: en oscuro sirven como texto p1, p9 y p10 (p2 y p8 solo para controles); en claro, p2 a p7 (p8 roza el límite y falla sobre `#EDEDED` con 4,29; p1 solo controles). Por eso **el acento no puede ser el mismo color en los dos temas**. Las combinaciones tienen sentido por parejas:

| Pareja | Oscuro | Claro | Pros | Contras |
|---|---|---|---|---|
| **A. Azul (recomendada)** | p9 `#4895EF`: 6,43 sobre `#0A0A0A`, 5,75 sobre `#18181B`; texto negro encima 6,82 (blanco 3,08, falla) | p7 `#3F37C9`: 7,40 sobre `#F5F5F5`, 6,90 sobre `#EDEDED`; texto blanco encima 8,07 | El tono más parecido entre los dos temas: la app se siente "la misma"; el azul es el color esperado para enlaces y selección; no se confunde con el rojo de error | Menos "rosa" en la identidad (el rosa queda para la IA y los efectos) |
| B. Rosa / morado | p1 `#F72585`: 5,24 sobre `#0A0A0A`, 4,69 sobre `#18181B`; texto negro encima 5,56 | p3 `#7209B7`: 7,90 sobre `#F5F5F5`; texto blanco encima 8,61 | El extremo más llamativo y personal de la paleta | Un botón rosa se confunde con el rojo de error y de "Grabar"; la ADR 0014 (D13) desaconseja el rosa saturado en áreas grandes; poco margen sobre `#18181B`; los dos temas no se parecen |
| C. Cian / violeta | p10 `#4CC9F0`: 10,30 sobre `#0A0A0A`; texto negro encima 10,92 | p4 `#560BAD`: 9,41 sobre `#F5F5F5`; texto blanco encima 10,26 | Contraste muy alto (ya cumple alto contraste) | El cian en oscuro es muy luminoso para un botón grande, y deja sin hueco al foco; los dos temas no se parecen |

**Estados del acento** (pareja A):

| Token | Oscuro | Claro |
|---|---|---|
| `accent` | p9 | p7 |
| `accent-hover` | p10 (texto negro 10,92) | p6 (texto blanco 11,92) |
| `accent-active` | p9 un paso más oscuro (a verificar) | p5 (texto blanco 11,09) |
| `text-on-accent` | `#000000` | `#FFFFFF` |
| `selection` (fondo de fila o texto seleccionado) | p9 mezclado con `surface` (~20 %; a verificar con `text` encima) | p7 mezclado con `surface` (~12 %; a verificar) |

En el *hover*, la luz "viaja" por tu paleta hacia el vecino más luminoso (oscuro) o más profundo (claro). La fila seleccionada lleva además una marca que no es color (barra lateral o icono), por WCAG 1.4.1.

**¿Acento secundario?** La lista de tokens de la ADR 0014 es cerrada y no tiene `accent-2`.
- **Opción A (recomendada): sin acento secundario.** El rosa y los morados aparecen en los efectos de luz, los degradados y la etiqueta de IA. Interfaz más sobria y minimalista.
- Opción B: añadir `accent-secondary` (p1 en oscuro, p2 en claro) para destacados (p. ej. "Nuevo", modo Interpretación). Exige cambiar la ADR 0014 y añade otro color que mantener.

---

## 3. Foco visible

Anillo `outline` de 2 px (3 px en alto contraste) separado 2 px del control (ADR 0014, D2). Gracias a la separación, el anillo se apoya en el fondo y no en el acento, así que basta con que contraste con los fondos; además se distingue del acento por la forma (un anillo alrededor).

| Tema | Opción | Contraste sobre fondos | Pros | Contras |
|---|---|---|---|---|
| Oscuro | **A. p10 `#4CC9F0` (recomendada)** | 10,30 / 9,74 / 9,21 | Tono distinto del acento (p9) y muy visible; "luz cian" como en tus referencias | Si `musicologo` usa p10 para una mano, en el modo Editar foco y mano se parecerían (ver sección 9) |
| Oscuro | B. p1 `#F72585` | 5,24 / 4,96 / 4,69 | Muy distinto del acento | Se lee como error o grabación |
| Oscuro | C. `text` (`#EDEDED`) | Holgado (a verificar) | Neutro, nunca choca | Sin personalidad |
| Claro | **A. p6 `#3A0CA3` (recomendada)** | 10,94 sobre `#F5F5F5`, 10,18 sobre `#EDEDED` | Máximo contraste de la paleta; de la familia del acento | Se parece al acento p7 (ΔE 0,093): se distingue por la forma, no por el color |
| Claro | B. p2 `#B5179E` | 5,38 / 5,01 | Muy distinto del acento | Magenta cerca del rojo de error; con protanopía se acerca a los morados (ΔE 0,056–0,070) |
| Claro | C. `text` (`#18181B`) | Holgado (a verificar) | Neutro | Sin personalidad |

`--sona-glow-focus` (decorativo) acompaña al anillo con un halo suave del mismo color; desaparece en alto contraste.

---

## 4. Estados: error, aviso, éxito e info

Rojo, ámbar y verde convencionales (aceptado por la autora). Ninguno está en la tabla de datos: **todos a verificar**. Elegidos para que no compitan con la paleta: rojos que tiran a coral en oscuro (se separan del rosa p1) y verdes y ámbares limpios. Cada estado se usa como texto o icono sobre su `-surface` y sobre las superficies normales, y `danger` también como relleno del botón de peligro.

| Token | Oscuro (rec.) | Claro (rec.) | Exigido |
|---|---|---|---|
| `danger` | `#F87171` | `#B91C1C` | ≥ 4,5 sobre `surface`, `surface-raised` y `danger-surface` |
| `text-on-danger` | `#0A0A0A` | `#FFFFFF` | ≥ 4,5 sobre `danger` |
| `danger-surface` | `#2A1215` | `#FEF2F2` | — (fondo) |
| `warning` | `#FBBF24` | `#B45309` | ≥ 4,5 |
| `warning-surface` | `#2A1F0A` | `#FFFBEB` | — |
| `success` | `#4ADE80` | `#15803D` | ≥ 4,5 |
| `success-surface` | `#0F2418` | `#F0FDF4` | — |
| `info` | p10 `#4CC9F0` (10,30 / 9,21) | p7 `#3F37C9` (7,40 / 6,90) | ≥ 4,5 |
| `info-surface` | p10 mezclado con `surface` (a verificar) | p7 mezclado con `surface` (a verificar) | — |

Alternativas:
- **Info:** A (recomendada) sale de la paleta, como arriba: coherente con la app. B: info = acento (p9 / p7); más simple, pero un aviso informativo se parecería a un enlace o a la selección.
- **Peligro en oscuro:** A (recomendada) botón coral claro con texto oscuro. B: el mismo rojo oscuro del tema claro (`#B91C1C` con texto blanco) en los dos temas; más reconocible como "peligro", pero en oscuro queda apagado y no sirve como color de texto (a verificar).
- **Rosa como peligro:** descartado por tu respuesta (convencionales), y porque el rosa queda para la IA.

Siempre con icono y texto, nunca solo el color (ADR 0014, D2).

---

## 5. Etiquetas de procedencia del dato

Son etiquetas pequeñas (icono + texto) junto a cada dato de la ficha (P3). La procedencia **no es un estado**: no recomiendo ámbar para "IA, por verificar", porque la ficha estará llena de datos de IA y todo se vería como un aviso.

**Forma recomendada:** etiqueta "contorneada": texto e icono en el color del token, borde fino del mismo color y fondo transparente o `surface`. Minimalista y con contraste comprobable. La alternativa con fondo tintado (mezcla del color con la superficie) es más vistosa y exige verificar cada par.

| Token | Texto | Oscuro | Claro | Icono (Lucide, propuesta) |
|---|---|---|---|---|
| `provenance-ai` | "IA, por verificar" | **p1 `#F72585`** (5,24 / 4,69). Alt.: p9 | **p2 `#B5179E`** (5,38 / 5,01 sobre `#EDEDED`). Alt.: p3 (7,90) | destellos (*sparkles*) |
| `provenance-user` | "Editado por mí" | **p10 `#4CC9F0`** (10,30 / 9,21). Alt.: `success` | **p7 `#3F37C9`** (7,40 / 6,90). Alt.: `success` | lápiz o persona |
| `provenance-source` | Nombre de la fuente | **`text-muted`** (a verificar). Alt.: `text` | **`text-muted`** (a verificar). Alt.: `text` | libro o globo |

Por qué: el rosa/magenta (el extremo "cálido" de tu paleta) marca lo que hay que revisar sin alarmar; el azul/cian (el "frío") marca lo tuyo, lo fiable; la fuente con nombre es neutra porque el nombre ya lo dice todo. Alternativa a la recomendada: "Editado por mí" en verde `success`, que se lee como "confirmado", pero mezcla procedencia con estados.

Riesgo a vigilar: p1 rosa y el rojo de error en oscuro. Se separan por tono (rosa frente a coral), por la forma (etiqueta frente a aviso) y por el texto.

---

## 6. Alto contraste (claro y oscuro)

Sin degradados, brillos ni sombras (se sustituyen por bordes de 2 px), todos los controles con borde y foco de 3 px (ADR 0014, D5 y D11).

### 6.1 Oscuro de alto contraste

| Token | Recomendada | Alternativa | Contraste |
|---|---|---|---|
| `bg` / `surface` / `surface-raised` | `#000000` / `#0A0A0A` / `#121212` | Todo `#000000` y separar solo con bordes | — |
| `text` | `#FFFFFF` | — | 21 sobre `#000000` |
| `text-muted` | `#D4D4D8` | `#E4E4E7` | ≥ 7 (a verificar) |
| `border-control` | `#A1A1AA` | `#FFFFFF` | ≥ 4,5 (a verificar) |
| `accent` | p10 `#4CC9F0` | — | 10,92 sobre `#000000`, 9,74 sobre `#121212`; texto negro encima 10,92. **p9 no vale** como texto (6,82 < 7) |
| `accent-hover` | p10 más claro (a verificar) | Mismo p10 con borde blanco | — |
| `focus-ring` | `#FFFFFF` | p10 | 21 / 10,92. Con el acento en p10, el foco blanco se distingue mejor |
| Estados | Coral, ámbar y verde más claros (p. ej. `#FCA5A5`, `#FCD34D`, `#86EFAC`) | — | ≥ 7 (a verificar) |
| `provenance-ai` | `text` + borde + icono | p1 aclarado (a verificar) | p1 da 5,56 sobre `#000000`: no llega a 7 |
| `provenance-user` | p10 | — | 10,92 |

### 6.2 Claro de alto contraste

| Token | Recomendada | Alternativa | Contraste |
|---|---|---|---|
| `bg` / `surface` / `surface-raised` | `#FFFFFF` / `#FFFFFF` / `#FFFFFF`, separadas por bordes | `bg` `#F5F5F5` | — |
| `surface-sunken` | `#F5F5F5` | `#FFFFFF` con borde | Evita `#EDEDED`: ahí p7 baja a 6,90 |
| `text` | `#000000` | — | 21 sobre `#FFFFFF` |
| `text-muted` | `#3F3F46` | `#27272A` | ≥ 7 (a verificar) |
| `border-control` | `#52525B` | `#000000` | ≥ 4,5 (a verificar) |
| `accent` | **p7 `#3F37C9`**, el mismo que en claro normal | p6 `#3A0CA3` (11,92) | p7: 8,07 sobre `#FFFFFF`, 7,40 sobre `#F5F5F5`; texto blanco encima 8,07. Pasa 7:1 sin cambiar de color |
| `accent-hover` | p6 | p5 | Texto blanco 11,92 / 11,09 |
| `focus-ring` | p6 `#3A0CA3` | `#000000` | 11,92 |
| Estados | Rojo, ámbar y verde más oscuros (p. ej. `#991B1B`, `#92400E`, `#166534`) | — | ≥ 7 (a verificar) |
| `provenance-ai` | p3 `#7209B7` | `text` + borde | 8,61 sobre `#FFFFFF`, 7,90 sobre `#F5F5F5`. p2 no vale (5,86 < 7) |
| `provenance-user` | p7 | — | 8,07 |

---

## 7. Uso decorativo de la paleta: degradados, brillos y luz

Lo decorativo no cuenta para el contraste, pero no puede ir detrás de texto pequeño ni distraer mientras se toca. Se apaga en alto contraste, con `forced-colors` y (la animación) con movimiento reducido.

**Degradados** (`--sona-gradient-accent`, `--sona-gradient-surface`):

| Tema | Opción recomendada | Alternativas |
|---|---|---|
| Oscuro | **p10 → p8 → p3** (de cian a morado, como tu referencia de la cascada) | p1 → p3 → p8 (rosa a azul, la paleta entera); p9 → p10 (sutil) |
| Claro | **p2 → p7** (magenta a índigo) | p3 → p8; p6 → p9 |

**Dónde (propuesta, de más a menos visible):**
1. **Cabecera de la ficha (P3)**: una franja fina o un resplandor difuso detrás del título. El título va sobre la zona más tenue (o fuera del degradado) y, si va encima, se comprueba contra los dos extremos (D9).
2. **Estado vacío de Mi librería (P1)** y pantalla de bienvenida: un "aura" suave de la paleta detrás de la ilustración o el mensaje.
3. **Mientras la IA genera la ficha**: un brillo que recorre la tarjeta de lado a lado (sin animación con movimiento reducido; entonces, texto "Generando…").
4. **Botón principal en oscuro**: `--sona-glow-accent`, halo difuso de p9 al pasar el ratón. En claro el halo apenas se ve: se sustituye por una sombra de color muy suave (p7 con transparencia).
5. **Indicador de la sección activa** en la navegación (P0): una línea fina con el degradado.
6. **Logo** (SONA-6): libre para usar la paleta entera.
7. **Fondo general en oscuro** (`--sona-gradient-surface`): un resplandor radial muy tenue (p3 o p7 al 6–8 % sobre `bg`) en una esquina. Opcional; a verificar que el texto encima sigue cumpliendo.

**Dónde no:** detrás de la partitura, en P4 mientras se graba o se toca (salvo la cascada), en tablas y listas largas, y en botones de peligro. El rosa p1 y el magenta p2 solo en detalles pequeños y nunca en halos grandes que parpadeen (ADR 0014, D13).

**Efectos de la cascada mágica** (`--sona-fx-glow-*`, `--sona-fx-spark`): propuesta de partida, que la autora ajusta en la página de muestra:
- Resplandores, de abajo arriba: **p10 → p9 → p8 → p7 → p3** (el "humo" de cian a morado de tu imagen 2).
- Chispas (`--sona-fx-spark`): **p10**, el más luminoso. Alternativa: blanco teñido de p10 (a verificar).
- Destello horizontal y partículas: p9 y p10. p1 solo como punto de color muy pequeño.

---

## 8. Fondo de la cascada en el tema claro (pregunta 14 de la ADR 0014)

Los efectos de luz se suman al fondo: sobre negro brillan y sobre blanco casi desaparecen.

| Opción | Qué es | Pros | Contras |
|---|---|---|---|
| **A. Escenario oscuro siempre (recomendada)** | La cascada (y la franja del teclado alrededor de las teclas) tiene fondo oscuro en los dos temas; el resto de la interfaz sigue el tema | Los efectos lucen igual en los dos temas; **los colores de las manos solo tienen que cumplir sobre un fondo oscuro** (la mitad de trabajo para `musicologo` y para el test); parece un escenario, como tus referencias | En claro, P4 tiene un bloque oscuro junto a la partitura clara (se separa con el teclado y un borde) |
| B. Oscuro solo en la cascada mágica | La cascada simple sigue el tema; la mágica cambia a fondo oscuro | En claro, la cascada simple es coherente con el tema | Al cambiar de modo, el fondo salta de blanco a negro; las manos tienen que cumplir en los dos fondos |
| C. Todo sigue el tema | En claro, fondo claro y efectos "en negativo": tonos oscuros de la paleta (p3 a p7), con sombras de color en vez de luz | Coherencia total con el tema | Se pierde el efecto de luz de tus referencias; más trabajo de diseño; dos juegos de efectos |

Si eliges A, falta decidir **el negro del escenario**:
- **A1 (recomendada): el mismo fondo del tema oscuro** (`#0A0A0A`): una sola referencia, y los colores de las manos se miden contra un solo fondo.
- A2: `#000000`, como en tus referencias; máximo brillo de los efectos.

En alto contraste, el escenario pasa a `#000000` en los dos temas.

---

## 9. Qué colores quedan para `musicologo` (manos, voces, partitura)

- La interfaz usa: **oscuro**: p9 (acento), p10 (foco, info, "Editado por mí"), p1 ("IA"); **claro**: p7 (acento, info, "Editado por mí"), p6 (foco), p2 ("IA"). Los degradados y efectos usan la paleta entera, pero son decorativos y no se mezclan con la información.
- Libres sin choque: **p1–p3 y p8** sobre el escenario oscuro de la cascada (con la opción A de la sección 8: p1 5,24, p2 3,38 y p8 3,94 sobre `#0A0A0A` pasan el 3:1 de los gráficos; p3 no, con 2,30); en la partitura en claro, **p2–p5** (p4 y p5 son casi iguales entre sí: ΔE 0,030).
- Conviene que una mano **no use el color exacto del foco ni de la selección** del tema (p10 en oscuro, p6/p7 en claro), porque en el modo Editar se confundirían. Si `musicologo` necesita p10 para una mano, el foco en oscuro puede pasar a `text` (opción C de la sección 3).
- `score-bg` y `score-ink` (propuesta, a confirmar con `musicologo`): `surface` y `text` del tema.
- **Tras la decisión (2026-12-06):** la autora eligió manos A (p1 y p8) y acento A (p9 / p7). El acento no coincide con ninguna mano, pero p9 y p7 quedan cerca de p8 (ver el bloque de decisión al principio). p9 ya no puede ser la MI en alto contraste oscuro.

---

## Preguntas para la autora (respondidas el 2026-12-06)

Respuestas en la sección ["Decisiones"](#decisiones). La recomendada va marcada con **(rec.)**.

1. **Fondos del tema oscuro** (`bg` / `surface` / `surface-raised`): A `#000000` / `#0A0A0A` / `#121212` · **B `#0A0A0A` / `#121212` / `#18181B` (rec.)** · C `#121212` / `#18181B` / `#1F1F23`.
2. **Fondos del tema claro** (`bg` / `surface`): **A gris `#F5F5F5` con tarjetas blancas (rec.)** · B blanco `#FFFFFF` con superficies `#FAFAFA` · C `#FAFAFA` con tarjetas blancas.
3. **Texto principal en oscuro:** **A `#EDEDED` (rec.)** · B blanco `#FFFFFF`. En claro: **A `#18181B` (rec.)** · B negro `#000000`.
4. **Grises:** **A neutros (rec.)** · B con un toque de violeta de tu paleta (lo probamos en la página de muestra).
5. **Acento (oscuro / claro):** **A azul: p9 `#4895EF` / p7 `#3F37C9` (rec.)** · B rosa/morado: p1 `#F72585` / p3 `#7209B7` · C cian/violeta: p10 `#4CC9F0` / p4 `#560BAD`.
6. **¿Acento secundario?** **A no; el rosa va en efectos y en la etiqueta de IA (rec.)** · B sí, `accent-secondary` (p1 / p2), cambiando la ADR 0014.
7. **Anillo de foco en oscuro:** **A p10 cian (rec.)** · B p1 rosa · C color del texto. **En claro:** **A p6 `#3A0CA3` (rec.)** · B p2 magenta · C color del texto.
8. **Estados:** ¿te valen los tonos de la sección 4 como punto de partida (coral, ámbar y verde claros en oscuro; rojo, ámbar y verde oscuros en claro)? **Rec.: sí**, a afinar en la página de muestra.
9. **Info:** **A de tu paleta, p10 / p7 (rec.)** · B igual que el acento.
10. **Botón de peligro en oscuro:** **A coral claro con texto oscuro (rec.)** · B rojo oscuro con texto blanco, igual que en claro.
11. **Etiquetas de procedencia:** **A "IA" en rosa/magenta (p1 / p2), "Editado por mí" en azul/cian (p10 / p7), fuente en gris (rec.)** · B "Editado por mí" en verde de éxito · C las tres en gris, distinguidas solo por icono y texto.
12. **Forma de las etiquetas:** **A contorneada: texto y borde de color, sin fondo (rec.)** · B con fondo tintado.
13. **Alto contraste oscuro:** acento **p10 (rec.)** y foco **A blanco (rec.)** / B p10. **Claro:** acento **p7, el mismo que en claro normal (rec.)** / B p6; foco **A p6 (rec.)** / B negro.
14. **Degradado principal en oscuro:** **A p10 → p8 → p3, cian a morado (rec.)** · B p1 → p3 → p8, rosa a azul · C p9 → p10. **En claro:** **A p2 → p7 (rec.)** · B p3 → p8.
15. **Dónde poner efectos de luz** (sección 7): ¿te valen los siete sitios propuestos? ¿Quitarías o añadirías alguno? **Rec.: 1 a 6 sí; el 7 (resplandor en el fondo general) probarlo antes.**
16. **Colores de la cascada mágica:** **resplandores p10 → p3 y chispas p10 (rec.)**, ajustables en la página de muestra.
17. **Fondo de la cascada en el tema claro:** **A escenario oscuro siempre (rec.)** · B oscuro solo en la cascada mágica · C todo sigue el tema. Si A: **A1 el negro del tema oscuro `#0A0A0A` (rec.)** · A2 negro puro `#000000`.

---

## Decisiones

Elegidas por la autora el 2026-12-06. Todas coinciden con la recomendación.

| # | Pregunta | Elegida | Valor |
|---|---|---|---|
| 1 | Fondos del tema oscuro | **B** | `#0A0A0A` / `#121212` / `#18181B`; `surface-sunken` `#000000` |
| 2 | Fondos del tema claro | **A** | `#F5F5F5` con tarjetas `#FFFFFF` (+ sombra sutil); `surface-sunken` `#EDEDED` |
| 3 | Texto principal | **A / A** | Oscuro `#EDEDED`; claro `#18181B` |
| 4 | Grises | **A** | Neutros (los teñidos de violeta se pueden probar en la página de muestra) |
| 5 | Acento | **A** (elegida expresamente) | Oscuro p9 `#4895EF`; claro p7 `#3F37C9`. Cerca del azul de la MI: se acepta (ver el bloque de decisión) |
| 6 | Acento secundario | **A** | No hay; el rosa va en efectos y en la etiqueta de IA |
| 7 | Foco | **A / A** | Oscuro p10 `#4CC9F0`; claro p6 `#3A0CA3` |
| 8 | Estados | **Sí** | Tonos de la sección 4 como punto de partida, a afinar en la página de muestra |
| 9 | Info | **A** | p10 / p7 |
| 10 | Peligro en oscuro | **A** | Coral claro `#F87171` con texto oscuro |
| 11 | Etiquetas de procedencia | **A** | "IA, por verificar" p1 / p2; "Editado por mí" p10 / p7; fuente en `text-muted` |
| 12 | Forma de las etiquetas | **A** | Contorneada: texto y borde de color, sin fondo |
| 13 | Alto contraste | **Rec. / A; rec. / A** | Oscuro: acento p10, foco `#FFFFFF`. Claro: acento p7, foco p6 |
| 14 | Degradado principal | **A / A** | Oscuro p10 → p8 → p3; claro p2 → p7 |
| 15 | Dónde poner efectos de luz | **Rec.** | Sitios 1 a 6 sí; el 7 (resplandor en el fondo general) se prueba antes |
| 16 | Cascada mágica | **Rec.** | Resplandores p10 → p3 y chispas p10, ajustables en la página de muestra. El color de los halos sigue la opción **E2** de `musicologo` (por registro), con luz según la velocidad y humo con el pedal |
| 17 | Fondo de la cascada | **A + A1** | Escenario oscuro siempre, `#0A0A0A`; `#000000` en alto contraste |
