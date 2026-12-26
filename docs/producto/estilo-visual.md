# Estilo visual de Sona (ideas de la autora)

> Fuente: la autora, 2026-12-06. **La paleta y el estilo los decide la autora.** `producto`, `musicologo` y `front` la ayudan sobre estas ideas (proponer variantes, comprobar contraste y daltonismo), pero no fijan valores sin su aprobación. El mecanismo técnico (herramienta, tokens, temas) está en la ADR 0014.

## Estilo

- Minimalista.
- Iconos pequeños y finos.
- Bordes finos y redondeados.
- Sombras sutiles.
- Efectos de luz.
- Animaciones suaves, no muy complejas, que den fluidez.

Todo esto se puede ajustar con las opciones de "Apariencia y accesibilidad" de Ajustes: tema (Sistema, Claro u Oscuro), alto contraste, tamaño y grosor del texto, fuente para dislexia, espaciado del texto, tamaño de los botones y reducir animaciones.

## Efectos de luz (referencias de la autora, 2026-12-06)

La autora pasó dos imágenes de referencia. No se guardan en el repo porque son de terceros; aquí se describen:

1. **Estelas de luz.** Sobre un fondo casi negro, unas estelas curvas y brillantes giran en elipse, con los colores de la paleta (rosa, morado, azul, cian). Hay un destello horizontal en el centro, reflejos suaves en el suelo y pequeñas partículas de luz. Es la referencia del **estilo de los efectos**.
2. **Cascada sobre un teclado.** Un piano visto de frente sobre fondo negro, con las notas como barras verticales luminosas que salen de las teclas hacia arriba. Al pulsar una tecla saltan chispas, y detrás hay humo o resplandores de color, de cian a morado. Es la referencia de la **forma de la cascada mágica**, que debe dibujarse con el estilo de la imagen 1.

Uso:
- **Decoraciones** puntuales de la interfaz (fondos, cabeceras, estados destacados), siempre decorativas.
- **Indicadores de carga** (elegidos por la autora el 2026-12-23, SONA-51), con los halos de la cascada mágica. Siempre junto a un texto que dice qué se está haciendo; con "Reducir animaciones" o alto contraste queda solo el texto. Las cuatro formas están en el componente `LightLoader` y se ven en la página de muestra:

  | Forma | Dónde |
  |---|---|
  | **Ola de halos** | Pantallas o zonas grandes: búsqueda de canciones, consulta de las fuentes y "Rellenar la ficha con IA" |
  | **Rueda de halos** | Cajas pequeñas: acordes y contexto con IA |
  | **Anillo de luz** | Guardado de la partitura, en pequeño (autora, 2026-12-25, SONA-61). Sustituye a "Guardando…": el texto lo leen los lectores de pantalla y se ve cuando no hay luz |
  | **Línea de luz** | Guardada para otros sitios |

  Las cargas cortas (librería, abrir una ficha, Ajustes) y los botones llevan solo texto.
- **Botones de IA** (SONA-51): los que piden algo a la IA ("Rellenar la ficha con IA", "Sugerir acordes con IA", "Generar el contexto con IA") llevan un borde de luz morado, azul y cian que cubre todo el contorno (`light` en `Button`). Solo gira al pasar el ratón o llegar con el teclado, a la misma velocidad en todo el borde; al salir se para. Al pasar el ratón, el texto se pone azul, como en los demás botones. Llevan el borde solo si se pueden usar o ya están en marcha. Con "Reducir animaciones" no gira; en alto contraste no hay luz y queda el borde normal.
- **Tarjetas de canción** (SONA-54): al pasar el ratón o llegar con el teclado aparece un degradado de luz desde la esquina superior derecha (`light-card`). El texto conserva su contraste (5,27:1 como mínimo). En alto contraste no hay degradado; con "Reducir animaciones" aparece sin transición.
- **Canción abierta** (autora, 2026-12-23, SONA-51): su tarjeta lleva un borde de luz fijo, de cian a morado y más grueso que el normal (`light-outline`), en lugar de la barra vertical. En alto contraste es un borde liso y grueso.
- **Inicio** (autora, 2026-12-23, SONA-55): contenido centrado en vertical y en horizontal, halo de luz suave detrás del título y el buscador (`bg-gradient-halo`), y el buscador con el borde de luz fijo de cian a morado (`light-outline`). En alto contraste no hay halo y el borde es liso y grueso. Los avisos de datos de IA por verificar llevan el icono y el color de la IA.
- **Movimiento de la librería** (SONA-54): la lista y la ficha se desplazan juntas, sin aparecer de repente. Con "Reducir animaciones" el cambio es instantáneo.
- **Modos de la cascada:**

  | Modo | Qué se ve |
  |---|---|
  | **Sin animación** | No se muestran notas cayendo ni subiendo. |
  | **Cascada simple** | Notas rectangulares, sin apenas decoración. Es la forma de la imagen 2, pero con los estilos de Sona. |
  | **Cascada mágica** | Cuando la usuaria toca el piano y las notas suben. Lleva más decoración y efectos: forma de la imagen 2 con el estilo de la imagen 1. |

  Hecha en SONA-81 (2026-12-26): de cada tecla sale una columna de luz de su color, con hebras irregulares casi blancas que rodean la barra, humo y un chorro de chispas claras. Nada sube recto: la columna se curva poco a poco y todo sigue su curva. La luz cae también sobre las teclas de alrededor, y al soltar la tecla la columna se despega y sube hasta arriba, donde se desvanece. Es más exagerada que la primera versión porque así lo pidió la autora, con tres imágenes de referencia (un anillo de fuego y dos cascadas con humo y chispas). Se ve en la página de muestra ("Mágica").

  La cascada mágica es **decorativa**: se apaga o pasa a la simple si se reducen las animaciones o se activa el alto contraste.

## Paleta

Los colores que dan tono a la aplicación, en este orden, de rosa a azul claro:

| # | Color |
|---|---|
| 1 | `#F72585` |
| 2 | `#B5179E` |
| 3 | `#7209B7` |
| 4 | `#560BAD` |
| 5 | `#480CA8` |
| 6 | `#3A0CA3` |
| 7 | `#3F37C9` |
| 8 | `#4361EE` |
| 9 | `#4895EF` |
| 10 | `#4CC9F0` |

## Borrar (autora, 2026-12-23, SONA-51)

Los botones de borrar van en **rojo** (`danger`): la canción, la clave de la IA y una sección de acordes con texto e icono rojos (variante `quiet-danger`), y el "Borrar" que lo confirma en el diálogo, con fondo rojo.

## Verificado (autora, 2026-12-23, SONA-51)

Lo que la autora marca como verificado sale en **verde**, el mismo de los avisos de éxito (`success`), con el icono de verificado: "IA, verificado" y el "Verificado" que acompaña a una fuente. Sin verificar, la etiqueta de la IA conserva su rosa. El texto y el icono lo dicen también sin color.

## Fondos

- **Modo oscuro:** negro o muy cercano al negro.
- **Modo claro:** blanco o gris.

## Contraste de la paleta (dato, no decisión)

Ratio de contraste WCAG de cada color con texto blanco o negro, y como color de texto o de control sobre un fondo casi negro (`#0A0A0A`) o gris muy claro (`#F5F5F5`). Esos dos fondos son solo ejemplos para medir.

| Color | Con texto blanco | Con texto negro | Sobre `#0A0A0A` | Sobre `#F5F5F5` |
|---|---|---|---|---|
| `#F72585` | 3,78 | 5,56 | 5,24 | 3,47 |
| `#B5179E` | 5,86 | 3,58 | 3,38 | 5,38 |
| `#7209B7` | 8,61 | 2,44 | 2,30 | 7,90 |
| `#560BAD` | 10,26 | 2,05 | 1,93 | 9,41 |
| `#480CA8` | 11,09 | 1,89 | 1,79 | 10,17 |
| `#3A0CA3` | 11,92 | 1,76 | 1,66 | 10,94 |
| `#3F37C9` | 8,07 | 2,60 | 2,45 | 7,40 |
| `#4361EE` | 5,02 | 4,18 | 3,94 | 4,60 |
| `#4895EF` | 3,08 | 6,82 | 6,43 | 2,82 |
| `#4CC9F0` | 1,92 | 10,92 | 10,30 | 1,76 |

Mínimos de WCAG 2.2 AA:
- **4,5:1** para el texto normal.
- **3:1** para el texto grande, los controles y los gráficos.
- En alto contraste se busca **7:1**.

Lo que se ve en la tabla:
- Los morados oscuros (3 a 7) destacan mucho sobre fondo claro y casi nada sobre fondo negro.
- El rosa (1) y los azules claros (9 y 10) funcionan al revés: destacan sobre negro y poco sobre claro.
- Cada tema toma de la paleta tonos distintos para los textos y controles de acento: el lado luminoso (p9, p10, p1) en oscuro y el lado profundo (p6, p7, p2) en claro. La autora lo decidió el 2026-12-06 (sección siguiente).

## Colores por rol (decididos)

> Decididos por la autora el 2026-12-06. Detalle, alternativas y contrastes en [`propuesta-colores.md`](propuesta-colores.md) (interfaz) y [`colores-musicales.md`](../musica/colores-musicales.md) (manos, voces, partitura y cascada). `pN` = color N de la paleta. Los valores marcados con * no están en la tabla de datos y los confirma el test de contraste (ADR 0014, D9) antes de pasar a `tokens.css`. AC = alto contraste.

| Rol | Oscuro | Claro | AC oscuro | AC claro |
|---|---|---|---|---|
| Fondo (`bg`) | `#0A0A0A` | `#F5F5F5` | `#000000` | `#FFFFFF` |
| Superficie / elevada | `#121212` / `#18181B` | `#FFFFFF` / `#FFFFFF` + sombra | `#0A0A0A` / `#121212` + borde | `#FFFFFF` / `#FFFFFF` + borde |
| Superficie hundida | `#000000` | `#EDEDED` | `#000000` | `#F5F5F5` |
| Texto / secundario | `#EDEDED`* / `#A1A1AA`* | `#18181B`* / `#52525B`* | `#FFFFFF` / `#D4D4D8`* | `#000000` / `#3F3F46`* |
| Borde decorativo / de control | `#27272A`* / `#71717A`* | `#E4E4E7`* / `#8A8A93`* | — / `#A1A1AA`* | — / `#52525B`* |
| Acento (texto encima) | p9 `#4895EF` (negro) | p7 `#3F37C9` (blanco) | p10 `#4CC9F0` (negro) | p7 `#3F37C9` (blanco) |
| Acento al pasar / pulsado | p10 / p9 más oscuro* | p6 / p5 | p10 más claro* | p6 |
| Foco | p10 `#4CC9F0` | p6 `#3A0CA3` | `#FFFFFF` (3 px) | p6 `#3A0CA3` (3 px) |
| Info | p10 | p7 | p10 | p7 |
| Peligro / aviso / éxito | `#F87171` / `#FBBF24` / `#4ADE80`* | `#B91C1C` / `#B45309` / `#15803D`* | `#FCA5A5` / `#FCD34D` / `#86EFAC`* | `#991B1B` / `#92400E` / `#166534`* |
| Etiqueta "IA, por verificar" | p1 `#F72585` | p2 `#B5179E` | `text` + borde + icono | p3 `#7209B7` |
| Etiqueta "Editado por mí" | p10 | p7 | p10 | p7 |
| Etiqueta de fuente con nombre | `text-muted` | `text-muted` | `text-muted` | `text-muted` |
| Degradado principal | p10 → p8 → p3 | p2 → p7 | sin degradados | sin degradados |
| Fondo de la cascada y el teclado (escenario) | `#0A0A0A` | `#0A0A0A` (escenario oscuro siempre) | `#000000` | `#000000` |
| Mano derecha (MD) | p1 `#F72585`, relleno sólido | p1 (sobre el escenario oscuro) | p1 `#F72585` | p1 (sobre el escenario `#000000`) |
| Mano izquierda (MI) | p8 `#4361EE`, contorno y rayas | p8 (sobre el escenario oscuro) | `#4868F5` (p8 aclarado; 4,57:1 sobre `#000000`) | `#4868F5` (mismo escenario `#000000`) |
| Cascada mágica | Halos por registro (E2): p3 grave → p10 agudo; chispas p10; luz según la velocidad; humo con el pedal | Igual (escenario oscuro) | Se vuelve a la cascada simple | Se vuelve a la cascada simple |

Notas:
- La partitura no lleva colores de mano (la mano la dice el pentagrama). Las voces siguen la opción V2 de `musicologo` (en Editar se atenúa la voz que no se edita), a futuro (SONA-45).
- Las manos se distinguen también sin color: MD relleno sólido, MI contorno y rayas, marca inferior en la tecla iluminada y leyenda fija "■ MD / ▨ MI"; sin rótulos en las notas por defecto.
- El acento (p9 / p7) queda cerca del azul de la MI (ΔE 0,132 / 0,107; 0,092 con p7 en deuteranopía). Se acepta porque las manos solo aparecen en la cascada y el teclado y llevan señales sin color.
