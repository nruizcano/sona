# Estilo visual de Sona (ideas de la autora)

> Fuente: la autora, 2026-12-06. **La paleta y el estilo los decide la autora.** `producto`, `musicologo` y `front` la ayudan sobre estas ideas (proponer variantes, comprobar contraste y daltonismo), pero no fijan valores sin su aprobación. El mecanismo técnico (herramienta, tokens, temas) está en la ADR 0014.

## Estilo

- Minimalista.
- Iconos pequeños y finos.
- Bordes finos y redondeados.
- Sombras sutiles.
- Efectos de luz.
- Animaciones suaves, no muy complejas, que den fluidez.

Todo esto se puede ajustar con las opciones de "Apariencia y accesibilidad" de Ajustes: tema (Sistema, Claro u Oscuro), alto contraste, tamaño y grosor del texto, fuente para dislexia, tamaño de los botones y reducir animaciones.

## Efectos de luz (referencias de la autora, 2026-12-06)

La autora pasó dos imágenes de referencia. No se guardan en el repo porque son de terceros; aquí se describen:

1. **Estelas de luz.** Sobre un fondo casi negro, unas estelas curvas y brillantes giran en elipse, con los colores de la paleta (rosa, morado, azul, cian). Hay un destello horizontal en el centro, reflejos suaves en el suelo y pequeñas partículas de luz. Es la referencia del **estilo de los efectos**.
2. **Cascada sobre un teclado.** Un piano visto de frente sobre fondo negro, con las notas como barras verticales luminosas que salen de las teclas hacia arriba. Al pulsar una tecla saltan chispas, y detrás hay humo o resplandores de color, de cian a morado. Es la referencia de la **forma de la cascada mágica**, que debe dibujarse con el estilo de la imagen 1.

Uso:
- **Decoraciones** puntuales de la interfaz (fondos, cabeceras, estados destacados), siempre decorativas.
- **Modos de la cascada:**

  | Modo | Qué se ve |
  |---|---|
  | **Sin animación** | No se muestran notas cayendo ni subiendo. |
  | **Cascada simple** | Notas rectangulares, sin apenas decoración. Es la forma de la imagen 2, pero con los estilos de Sona. |
  | **Cascada mágica** (nombre provisional) | Cuando la usuaria toca el piano y las notas suben. Lleva más decoración y efectos: forma de la imagen 2 con el estilo de la imagen 1. |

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
- Es probable que cada tema necesite tomar de la paleta tonos distintos para los textos y controles de acento. La autora decide cómo, con la ayuda de `producto`.
