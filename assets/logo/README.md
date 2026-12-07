# Logo de Sona

Fuentes del logo (SONA-6). Están fuera de `resources/` porque no se empaquetan
con la app.

El personaje es propio y lo diseñó la autora: una pianista con cascos, vista
de busto, dibujada solo con su contorno. Los SVG están calcados de su boceto:
cada trazo sigue la línea central del dibujo, con un solo grosor y con extremos
y uniones redondeados.

| Fichero                    | Uso                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `sona-logo.svg`            | Logo principal: trazo blanco con brillo sobre la rueda de la paleta, muy difuminada, en un cuadrado redondeado. |
| `sona-symbol.svg`          | Símbolo para tamaños pequeños (16 a 48 px): solo la cabeza, más grande y con trazo grueso.                     |
| `sona-logo-mono-white.svg` | Monocromo blanco, sin fondo, para fondos oscuros.                                                              |
| `sona-logo-mono-black.svg` | Monocromo negro (`#0A0A0A`), sin fondo, para fondos claros.                                                    |

`npm run logo:icons` genera, con el Electron del proyecto,
`resources/icon.png` (512 px) y `resources/icon.ico`. El `.ico` usa el símbolo
de 16 a 48 px y el logo completo a 64 y 256 px. Si cambia un SVG, hay que
regenerar los iconos.

Las variantes y el símbolo se derivan del logo principal: un cambio en el
dibujo se hace primero en `sona-logo.svg` y después se traslada a los demás.
