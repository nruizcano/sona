# Accesibilidad en Sona

> Documento del agente `arquitecto` (SONA-43). Lo revisa `producto`. Es la guía de uso diario de la [ADR 0014](decisiones/0014-estilos-ui.md) (D10): traduce sus decisiones a reglas concretas y a una lista de comprobación. **El mecanismo lo fija la ADR**; si algo de aquí la contradice, manda la ADR y se corrige este documento.
> Se aplica a **todo ticket o PR que toque la interfaz** (`src/renderer/`, textos de la interfaz, diálogos nativos de `main`). Los tickets de `front` lo citan en su descripción.

---

## 1. Objetivo y normativa

- **Objetivo: WCAG 2.2 nivel AA como mínimo** en toda la interfaz. Es un requisito de primer nivel de la autora.
- **Alto contraste propio** (`data-contrast="high"`): texto a **7:1** (WCAG 1.4.6, AAA) y controles y foco a 4,5:1.
- Algunos criterios AAA baratos y útiles también se adoptan: 2.3.3 (animaciones por interacción, con el ajuste "Reducir animaciones").
- Además, de la **EN 301 549** (cláusula 11, software): respetar el tema, el contraste y el tamaño de texto de Windows, y funcionar con el **Narrador** y **NVDA**.
- **Ley Europea de Accesibilidad** (Directiva (UE) 2019/882; Ley 11/2023 en España): hoy **no obliga** a Sona. El análisis, con lo que pasaría si un día se distribuyera, está en la [ADR 0014, "Normativa de accesibilidad"](decisiones/0014-estilos-ui.md#normativa-de-accesibilidad). No se repite aquí.

WCAG está pensada para la web. Para una app de escritorio se aplica con la guía **WCAG2ICT**: donde WCAG dice "página", en Sona se lee "pantalla" o "diálogo".

---

## 2. Definición de hecho: lista para cada ticket o PR de interfaz

Se marca en la descripción del PR (casilla de la plantilla). Si un punto no aplica, se dice por qué.

**Color y contraste**
- [ ] Solo se usan **tokens** (`bg-surface`, `text-muted`…): ningún color literal ni clase de color arbitraria (ADR 0014 D3, D8).
- [ ] Contraste correcto en los **cuatro juegos**: claro, oscuro, claro de alto contraste y oscuro de alto contraste. Texto 4,5:1 (7:1 en alto contraste); texto grande, bordes de controles, foco y gráficos 3:1 (4,5:1 en alto contraste). Si se añade un par texto/fondo nuevo, se añade al test de contraste.
- [ ] **Nada depende solo del color** (WCAG 1.4.1): estados, errores, manos, voces, selección y procedencia llevan además texto, icono, forma, relleno o borde.

**Teclado y foco**
- [ ] Todo se puede hacer **solo con teclado** (WCAG 2.1.1): Tab y Mayús+Tab recorren los controles; Enter y Espacio activan; las flechas mueven dentro de pestañas, menús, listas y la partitura; `Escape` cierra.
- [ ] **Orden de foco lógico** (2.4.3): sigue el orden visual de lectura. Sin `tabindex` positivos.
- [ ] Sin **trampas de foco** (2.1.2), salvo dentro de un diálogo abierto, que se cierra con `Escape`. Al cerrar, el foco **vuelve** al control que lo abrió.
- [ ] **Foco visible siempre** (2.4.7): `outline` de 2 px (3 px en alto contraste) con `focus-ring`, en `:focus-visible`. Nunca `outline: none` sin sustituto.
- [ ] El foco **no queda tapado** por barras fijas, *toasts* ni paneles (2.4.11; `scroll-padding`).
- [ ] Los **atajos de una sola tecla** (p. ej. duraciones en el editor) solo actúan con el foco en su zona, o se pueden desactivar (2.1.4).
- [ ] Lo que se hace **arrastrando** tiene alternativa sin arrastre: botones, flechas o menú (2.5.7).

**Nombres, roles y estados**
- [ ] Cada control tiene **nombre accesible** (4.1.2): texto visible o, en botones de solo icono, `label` → `aria-label` + *tooltip*. El nombre accesible **contiene el texto visible** (2.5.3).
- [ ] **HTML nativo primero** (`button`, `input`, `select`, `dialog`…); Base UI desde `src/renderer/src/ui/` para lo complejo. Nunca un `div` clicable.
- [ ] Los estados se exponen: `aria-pressed`, `aria-selected`, `aria-expanded`, `aria-invalid`, `aria-busy`, `disabled`.
- [ ] Campos con **etiqueta visible**, descripción y error enlazados con `aria-describedby`; el error dice qué pasa y cómo arreglarlo (3.3.1, 3.3.3).
- [ ] Títulos de pantalla y encabezados (`h1`, `h2`…) en orden; regiones con `main`, `nav`, `aside` (1.3.1, 2.4.6).
- [ ] Iconos decorativos con `aria-hidden="true"` (lo pone `Icon`); ningún icono transmite información sin texto o nombre accesible.

**Cambios y avisos**
- [ ] Los **cambios que no mueven el foco** se anuncian (4.1.3): `role="status"` o `aria-live="polite"` para estados ("Guardado", "Grabando", selección en la partitura); `role="alert"` solo para errores nuevos.
- [ ] Los avisos que piden una acción **no desaparecen solos** (2.2.1). Los *toasts* informativos duran lo suficiente y se pueden cerrar.
- [ ] Los *tooltips* y contenidos que aparecen al pasar el ratón o al enfocar se pueden cerrar con `Escape`, se puede pasar el ratón por encima sin que se cierren y no tapan lo enfocado (1.4.13).

**Movimiento y destellos**
- [ ] Las transiciones usan los tokens `--sona-duration-*` (valen `0s` con movimiento reducido). No se usan `motion-safe:` ni `motion-reduce:`; lo animado con JS consulta `useReducedMotion()` (ADR 0014 D6).
- [ ] Solo se animan `opacity`, `transform`, colores y sombras; nunca el tamaño ni la posición de la maquetación.
- [ ] **Destellos** (2.3.1): nada parpadea más de 3 veces por segundo en un área grande; sin destellos de fondo ni a pantalla completa; sin rojo saturado parpadeando (ADR 0014 D13).

**Alto contraste y `forced-colors`**
- [ ] Probado con `data-contrast="high"` (claro y oscuro): todos los controles con borde, sin brillos ni degradados.
- [ ] Probado con `forced-colors: active` (tema de contraste de Windows): no se usa `forced-color-adjust: none`; todo control tiene borde (aunque sea `transparent`); iconos con `currentColor`; los estados que dependen de un fondo (pestaña activa, opción elegida) llevan también borde, subrayado o icono.

**Texto, controles y fuentes**
- [ ] Nada se corta ni se solapa con el texto al **100, 125, 150, 175 y 200 %** (1.4.4), con los tres **tamaños de control** (compacto, normal, grande) y con el **grosor** en negrita.
- [ ] Al 200 % en la ventana mínima (960 × 600) las pantallas de texto se **reorganizan** sin *scroll* horizontal (1.4.10).
- [ ] Probado con las tres **fuentes** (Segoe UI, Atkinson Hyperlegible Next, Lexend) en el tamaño mayor: Lexend es más ancha.
- [ ] Tamaños en `rem`; controles con `min-height`, nunca `height` fija; sin anchos fijos en textos; el texto parte línea en lugar de usar puntos suspensivos (solo se recortan datos largos de la usuaria, y se pueden leer enteros).
- [ ] **Área clicable mínima de 24 × 24 px** en cualquier nivel (2.5.8, `--sona-target-min`).

**Idiomas**
- [ ] Todos los textos salen del catálogo, en **`es` y `en-GB`** (ADR 0012). Probado en los dos: el inglés suele ser más largo y no debe cortarse.
- [ ] `<html lang>` sigue al idioma efectivo. Los nombres de notas que lee un lector de pantalla usan la **forma larga accesible** del formateador musical (`terminologia.md` §1).

**Tests**
- [ ] Test del componente o de la pantalla con `expectNoAxeViolations` en sus estados principales (vacío, con datos, error, diálogo abierto).
- [ ] Test de teclado con `user-event`: se alcanza con Tab, se usa con Enter, Espacio o flechas, `Escape` cierra y el foco vuelve.
- [ ] Hecha la **comprobación manual** de la sección 4 que corresponda al cambio.

---

## 3. Qué comprueba la CI

Lo implementa `front` en SONA-5 (ADR 0014 D8 y D9). Hasta entonces, estas comprobaciones se hacen a mano. Corren en `npm run lint` y `npm run test`, y por tanto en el workflow de CI.

| Comprobación | Qué detecta | Dónde |
|---|---|---|
| `axe-core` | Infracciones en el DOM: nombres, roles, atributos ARIA, etiquetas, estructura. **No mide el contraste** (jsdom no calcula estilos). | `expectNoAxeViolations(container)` en `src/renderer/src/test/axe.ts`, en el test de cada componente de `ui/` y de cada pantalla |
| Tests de teclado y foco | Tab, Enter, Espacio, flechas, `Escape` y vuelta del foco | Tests con `user-event` |
| **Contraste de los tokens** | Los pares texto/fondo, borde/fondo y manos/fondo de `tokens.css` en los cuatro juegos, con los umbrales de la sección 2; también contra cada extremo de un degradado | `src/renderer/src/styles/contrast.test.ts` |
| **Daltonismo simulado** | Distancia mínima (OKLab) entre `hand-right` y `hand-left`, y entre `voice-1` y `voice-2`, con protanopía, deuteranopía y tritanopía | Mismo test |
| Fondo de la ventana | `WINDOW_BACKGROUND` coincide con `--sona-color-bg` (sin destello al arrancar) | Test `node` |
| Lint `jsx-a11y` | `eslint-plugin-jsx-a11y-x` (`strict`): `alt-text`, elementos estáticos con eventos, roles incorrectos… | `eslint.config.mjs` |
| **Colores fuera de tokens** | Clases desconocidas o de color arbitrario (`bg-[#…]`, `bg-red-500`), `motion-safe:`/`motion-reduce:`, `z-<número>`; literales `#…` o `rgb(` en `.ts`/`.tsx` | `eslint-plugin-better-tailwindcss` y `no-restricted-syntax` |
| Importaciones | `@base-ui/react` y `lucide-react` solo dentro de `src/renderer/src/ui/` | `no-restricted-imports` |
| Textos e idiomas | Paridad de catálogos `es`/`en-GB`; textos sin traducir | Tests de catálogos e `npm run i18n:lint` |

La CI **no** sustituye la prueba manual: no oye lo que dice un lector de pantalla, no ve un tema de contraste real ni sabe si algo se corta.

---

## 4. Qué se prueba a mano (Windows 11)

Se prueba con la app en marcha (`npm run dev`, desde Windows), en la pantalla del ticket y en la **página de muestra** (ADR 0014 D7), que permite cambiar contraste, tamaño de texto, grosor, fuente, controles, movimiento e idioma sin tocar los ajustes guardados.

### Solo con teclado
1. Desenchufa o ignora el ratón.
2. Recorre el flujo del ticket de principio a fin con Tab, Mayús+Tab, Enter, Espacio, flechas y `Escape`.
3. Comprueba que el foco se ve **en todo momento**, que el orden tiene sentido y que nunca se queda atrapado ni se pierde (por ejemplo, al cerrar un diálogo o borrar un elemento de una lista).

### Narrador
1. Actívalo y desactívalo con **Ctrl+Win+Enter**.
2. La **tecla Narrador** es Bloq Mayús o Insert. **Narrador+Espacio** cambia entre el modo de examen (leer) y el de interacción (usar controles).
3. Recorre la pantalla con Tab y escucha de cada control: **nombre, rol y estado** ("Grabar, botón", "Metrónomo, interruptor, activado").
4. Provoca los avisos (error, guardado, selección en la partitura) y comprueba que se anuncian **sin mover el foco**.
5. Ctrl calla la voz.

### NVDA
1. Descárgalo gratis de nvaccess.org (instalado o portátil).
2. La **tecla NVDA** es Insert. **NVDA+Espacio** cambia entre el modo exploración y el modo foco.
3. **NVDA+F7** abre la lista de encabezados, enlaces y regiones: sirve para revisar la estructura.
4. **Herramientas → Visor de voz** muestra por escrito lo que dice: útil para comprobar textos y orden sin depender del oído.
5. Repite los pasos 3 y 4 del Narrador. Si los dos lectores difieren, gana lo que dicen las pautas ARIA; se anota en el PR.

### Temas de contraste de Windows (`forced-colors`)
1. **Configuración → Accesibilidad → Temas de contraste**, elige uno y pulsa **Aplicar**. Atajo para activarlo y desactivarlo: **Alt izq.+Mayús izq.+Impr Pant**.
2. Prueba al menos un tema **oscuro** (Noche o Acuático) y uno **claro** (Desierto).
3. Comprueba que se ven todos los bordes de los controles, el foco, los iconos, la pestaña activa y la opción elegida; y que la partitura, la cascada y el teclado usan los colores del sistema y siguen distinguiendo las manos y las voces sin color.

### Alto contraste propio
1. En Ajustes › Apariencia y accesibilidad (o en la página de muestra), contraste **alto**, en claro y en oscuro.
2. Comprueba que no hay brillos ni degradados, que los controles tienen borde y que la cascada mágica pasa a la simple.

### Tamaño de texto y escalado
1. En la app: los cinco tamaños de texto × los tres tamaños de control, en `es` y en `en-GB`; y las tres fuentes en el 200 %. Nada se corta ni se solapa.
2. Al 200 %, con la ventana al tamaño mínimo: la barra lateral se pliega a iconos y no hay *scroll* horizontal en las pantallas de texto.
3. **Escalado de Windows:** Configuración → Sistema → Pantalla → **Escala**, 150 %. Todo se ve nítido y en su sitio (también los Canvas, que usan `devicePixelRatio`).
4. **Tamaño del texto de Windows:** Configuración → Accesibilidad → **Tamaño del texto**, por ejemplo 150 %. Anota en la ADR 0014 si la app lo respeta (está pendiente de verificar).

### Movimiento reducido
1. Configuración → Accesibilidad → Efectos visuales → **Efectos de animación**, desactivado. Con `ui.motion = system`, la app deja de animar.
2. Repite con `ui.motion = reduce` y los efectos de Windows activados.
3. Comprueba: sin transiciones ni desvanecidos; *spinners* sustituidos por "Cargando…"; cursor de reproducción a saltos; la partitura salta por sistema; el metrónomo visual cambia de número sin desvanecido; la cascada mágica pasa a la simple.

### Lectura a distancia desde el piano (P4)
1. Siéntate en la banqueta, a la distancia habitual de la pantalla, con la app en P4 y el tamaño de texto por defecto.
2. Comprueba que se distinguen sin acercarse: **Grabar, Reproducir y Parar**, el estado (pre-conteo, grabando, reproduciendo), el **tiempo del metrónomo**, el compás actual y qué mano es cada nota de la cascada.
3. Repite con el tema claro y el oscuro, y con la luz habitual de la habitación.

---

## 5. Casos de Sona

### Partitura (VexFlow, SVG)
- Cada **sistema** es `role="img"` con `aria-label` ("Sistema 2, compases 5 a 8").
- La **selección y el cursor** se anuncian en una región `aria-live="polite"` con la **forma larga accesible** ("fa sostenido 4, negra, voz 1, mano derecha"). En español, siempre en solfeo, aunque la preferencia sea letras.
- **Edición con teclado** como vía principal sin ratón (H-048): flechas para mover la selección y cambiar la altura, atajos para duración, voz y pentagrama. Todo lo que se hace arrastrando tiene equivalente con teclado (2.5.7).
- El foco entra en la partitura como **un solo punto de tabulación**; dentro, las flechas mueven la selección nota a nota y compás a compás. Tab sale de la partitura al siguiente control.
- **Nunca solo el color:** voces por dirección de plicas; nota seleccionada con caja de fondo `score-selection`; borrador con fondo y marca con texto ("Toma 3").
- Los colores llegan a VexFlow con `readThemeColors()`; al cambiar de tema o contraste se **redibuja**. En `forced-colors` VexFlow usa los colores del sistema, porque el SVG no los toma solo.
- La partitura tiene su propio zoom y **no escala** con el tamaño de texto ni cambia de fuente.
- Leer la partitura entera con lector de pantalla queda **fuera del MVP**. El MusicXML exportado sirve para herramientas especializadas.

### Teclado y cascada (Canvas 2D)
- Son `role="img"` con un `aria-label` fijo. **No se anuncian nota a nota** (sería ruido); lo tocado queda en la partitura, que sí es accesible.
- **Manos sin depender del color:** relleno distinto por mano (p. ej. sólido frente a rayado) y, si se decide, abreviatura "MD"/"MI" ("RH"/"LH" en `en-GB`, `terminologia.md`). La tecla pulsada cambia de relleno y lleva una marca abajo.
- Los rótulos (nombres de nota) **escalan** con el tamaño de texto y usan la fuente elegida.
- **Tres modos de cascada** (ADR 0014 D13). Se dibuja siempre el **modo efectivo**, el más sencillo que permitan los ajustes:

  | Modo | Cuándo |
  |---|---|
  | **Sin animación** (solo teclado iluminado) | Si la usuaria lo elige |
  | **Simple** | Como máximo con movimiento reducido, alto contraste (sin resplandores) o `forced-colors` (colores del sistema y relleno por mano); al reproducir; o si el rendimiento no llega |
  | **Mágica** | Solo si se elige, sin ninguna de las condiciones anteriores, y solo para lo que la usuaria toca |

- En alto contraste, el contorno de la MI pasa de 2 a 3 px y sus rayas se ensanchan. Una nota que suena se aclara a la vez que se enciende su tecla (SONA-67).
- La cascada mágica es **solo decoración**: quitarla nunca quita información. Si pasa a la simple por los ajustes o por rendimiento, lo dice un texto con `role="status"` (SONA-81).
- **Destellos:** halos y chispas locales a la tecla, sin destellos de fondo; ataque y caída suaves (≥ 150 ms); notas repetidas en la misma tecla funden su halo; el rosa saturado (`#F72585`, `#B5179E`) no se usa en halos grandes. Se revisa con una toma de prueba a 10 notas por segundo: en la página de muestra, "Mágica, notas muy rápidas" (SONA-81).

### Grabación MIDI y metrónomo (P4)
- **Grabar, Reproducir y Parar** son botones con texto o nombre accesible, alcanzables con teclado y con atajo. La barra de transporte usa siempre **un tamaño de control más** que el elegido.
- El **estado** (pre-conteo, grabando, reproduciendo, parado) se ve con texto e icono, no solo con un punto rojo, y se anuncia con `role="status"`.
- El **pre-conteo** se anuncia (`aria-live`) y se ve como número de tiempo (1-2-3-4).
- **Metrónomo visual:** indicador pequeño que cambia de número; nunca un destello grande (a 180 bpm o más daría 3 destellos por segundo).
- "Seguir mi pulso" y el metrónomo son interruptores (`role="switch"`) con su estado.
- Grabar necesita el piano por naturaleza (excepción aceptable). Todo lo demás (editar, reproducir, Ajustar pulso, aceptar o descartar borradores) funciona **sin piano** y con teclado.
- Piano desconectado: el botón Grabar está desactivado **y** un texto explica por qué.
- **Ajustar pulso:** tempo y compás con campos o selectores accesibles; las anclas ("esta nota es el tiempo 1 del compás N") se pueden fijar con teclado, no solo arrastrando.
- La reproducción solo suena por acción de la usuaria, y Parar la detiene (1.4.2, 2.2.2). Un solo botón hace las dos cosas y no pierde el foco; Ctrl+Espacio lo maneja desde cualquier punto (SONA-68).
- La línea de la reproducción **salta** de nota en nota, no se desliza, y el avance no se anuncia compás a compás. Con la ventana baja solo se desplaza la partitura: Parar sigue a la vista (SONA-68).

### Diálogos de la IA y avisos de coste
- La **confirmación de una acción cara** (ADR 0006) es un `AlertDialog`: el título dice qué se va a hacer; la descripción, el coste estimado en euros en texto ("Costará unos 0,14 € (como mucho 0,37 €), aprox.", formateado con `Intl`). El foco inicial va a **Cancelar**, no a la acción que gasta.
- **IA en pausa** (sin clave, clave no válida, límite alcanzado, crédito agotado): la sección se desactiva con un aviso de texto que dice el motivo y enlaza a Ajustes. No basta con atenuarla.
- Las respuestas de la IA que llegan por partes se anuncian **al terminar**, no frase a frase; mientras tanto, `aria-busy` y "Generando…".
- La **procedencia** ("IA, por verificar", "Editado por mí", fuente) es texto con icono; el color solo refuerza.
- **Campo de la clave de la API:** se puede pegar (WCAG 3.3.8); nunca se muestra entera; el botón "Probar" anuncia el resultado.

### Diálogos nativos de fallo de la base de datos (ADR 0013)
- Son `dialog.showMessageBoxSync` de Windows: el Narrador y NVDA los leen y el sistema les aplica el tema de contraste. No hay que añadir nada, pero sí cuidar:
  - **Textos** del catálogo de `main` en `es` y `en-GB`, claros y sin jerga; el código técnico al final del detalle ("Código: …").
  - **Botones con verbo** ("Reintentar", "Restaurar copia…", "Salir"), nunca "Aceptar" a secas.
  - En las acciones destructivas ("Empezar con una base de datos vacía…"), **Cancelar es el botón predeterminado**: Intro o Esc no destruyen nada.
- Prueba manual cuando cambien: abrirlos con el Narrador activo y con un tema de contraste.
- Los **diálogos de abrir y guardar** también son de Windows; solo se traducen el título, el botón y los filtros (ADR 0012 D6).

---

## 6. Espaciado del texto (WCAG 1.4.12)

Implementado en [SONA-44](https://nerearuizcano.atlassian.net/browse/SONA-44) (2026-12-07); detalles en la [ADR 0014](decisiones/0014-estilos-ui.md#trabajo-futuro-espaciado-del-texto-no-entra-en-el-mvp).

- **Es obligatorio** que la interfaz **aguante** sin perder contenido ni funciones: interlineado 1,5 veces el tamaño de la fuente, espacio tras párrafo 2 veces, entre letras 0,12 veces y entre palabras 0,16 veces. Por eso los componentes usan los tokens de interlineado y no fijan alturas, ni usan `truncate`, `line-clamp` ni `overflow-hidden` en texto (lo comprueba un test).
- **Ajuste "Espaciado del texto"** en "Apariencia y accesibilidad" (`ui.textSpacing`: `normal` | `wide`, aplicado como `data-text-spacing`), con los tokens `--sona-leading-body`, `--sona-leading-tight`, `--sona-tracking-body`, `--sona-word-spacing` y `--sona-paragraph-spacing`. El nivel "amplio" usa los valores de arriba (interlineado 1,75 en el cuerpo y 1,5 en los títulos).
- **Prueba manual:** con "Amplio", en los cinco tamaños de texto, las tres fuentes y los dos idiomas (lo más exigente: 200 % + Lexend + negrita + controles grandes). Mirar la barra lateral (desplegada y plegada), la biblioteca, "Nueva canción", todas las secciones de Ajustes y la página de muestra: nada se corta ni se solapa y no aparece scroll horizontal.

---

## 7. Referencias

- [ADR 0014](decisiones/0014-estilos-ui.md): mecanismo de estilos, tokens, temas, ajustes de apariencia y verificación.
- [ADR 0003](decisiones/0003-editor-render-partitura.md) (partitura y cascada), [ADR 0004](decisiones/0004-grabacion-midi-ajustar-pulso.md) (grabación y metrónomo), [ADR 0006](decisiones/0006-control-gasto-ia.md) (avisos de coste), [ADR 0012](decisiones/0012-internacionalizacion.md) (idiomas), [ADR 0013](decisiones/0013-copias-migraciones-fallos-bd.md) (diálogos de fallo de la BD).
- [`producto/estilo-visual.md`](producto/estilo-visual.md), [`producto/pantallas.md`](producto/pantallas.md), [`musica/terminologia.md`](musica/terminologia.md) (forma larga accesible).
- WCAG 2.2: https://www.w3.org/TR/WCAG22/ · Guía rápida: https://www.w3.org/WAI/WCAG22/quickref/ · WCAG2ICT: https://www.w3.org/TR/wcag2ict-22/
- Patrones ARIA (APG): https://www.w3.org/WAI/ARIA/apg/
- Microsoft, temas de contraste en Windows: https://support.microsoft.com/accessibility/windows/change-color-contrast-in-windows
- NVDA: https://www.nvaccess.org/
