# 0014 — Estilos de la interfaz: Tailwind CSS 4 con tokens propios, primitivas accesibles de Base UI, tema claro y oscuro, y apariencia ajustable
Estado: aceptada
Fecha: 2026-12-06 (propuesta y aceptación); actualizada el 2026-12-06 con la asignación de la paleta (ver "Actualización 2026-12-06: asignación de la paleta")

> Documento del agente `arquitecto`. Ticket SONA-5 ("Definir estilos base de la UI"), que bloquea SONA-23 (navegación y armazón) y SONA-6 (logo). Fija **cómo** se escriben los estilos, qué primitivas dan la accesibilidad de los componentes complejos, cómo se definen y exponen los tokens (también para VexFlow, la cascada y el teclado), los temas, los ajustes de apariencia y accesibilidad, y cómo se verifica la accesibilidad de forma continua.
> **No fija valores**: la paleta, la estética y la "personalidad" visual las decide la autora (ver D3 y "Preguntas para la autora"). Esta ADR fija los nombres, la estructura, los umbrales de contraste y el mecanismo.
> Versiones y descargas consultadas el 2026-12-06 con `npm view` y `api.npmjs.org` (última semana). **Probado de verdad** en carpetas temporales de `%TEMP%`, fuera del repo, con las versiones del proyecto (React 19.3.1, Vite 8.4.1, Vitest 5.1.2, jsdom 31.0.1, Testing Library 16.3.3, ESLint 10.16, TypeScript 6.0.3) y con el Electron 45.6.1 del repo (Chromium 156). Resultados en "Pruebas realizadas".

---

## Contexto

**Estado actual.** El renderer tiene un único `styles.css` global (fuentes de la ADR 0012 D8, `color-scheme: light dark` y cuatro reglas de maquetación), sin tokens ni componentes. Los controles que hay (selector de idioma) son HTML nativo sin estilo.

**Qué pide SONA-5.** Herramienta de estilos; tokens (paleta, colores musicales, tipografía, espaciado, radios, sombras, capas); componentes base (botón principal/secundario/peligro, campo, selector, casilla, pestañas, tarjeta/fila de lista, aviso de error, diálogo de confirmación, etiqueta de procedencia); accesibilidad; y una página de muestra.

**Decisiones de la autora (2026-12-06), que esta ADR recoge como requisitos:**

1. **La paleta y el estilo los decide ella.** Ningún agente fija valores de color sin su aprobación. Sus ideas están en [`docs/producto/estilo-visual.md`](../producto/estilo-visual.md): estilo minimalista, iconos pequeños y finos, bordes finos y redondeados, sombras sutiles, efectos de luz y animaciones suaves; paleta de diez colores de rosa (`#F72585`) a azul claro (`#4CC9F0`); fondo negro o casi negro en oscuro, y blanco o gris en claro. Es un estilo propio y marcado: **la herramienta no puede imponer otro**.
2. **Modo claro y oscuro desde el MVP**; por defecto, **el del sistema** (Windows).
3. **La accesibilidad es un requisito de primer nivel**: cumplir la normativa, WCAG 2.2 AA como mínimo.
4. Ajustes de **apariencia y accesibilidad** en la app: **tamaño de texto**, **grosor del texto**, **tamaño de los botones**, **reducir animaciones**, **alto contraste** y **fuente pensada para dislexia**.

**Restricciones técnicas que pesan en la elección:**

- **Partitura en SVG (VexFlow) y cascada/teclado en Canvas 2D** (ADR 0003). Ninguno de los dos entiende `var(--…)`: necesitan colores concretos desde JavaScript, y redibujar al cambiar de tema o de contraste.
- **CSP estricta** (`index.html`, ADR 0010): `style-src 'self' 'unsafe-inline'`, con una nota para quitar `'unsafe-inline'` en producción. Un CSS estático encaja mejor que el CSS-in-JS en tiempo de ejecución.
- **Tests en jsdom** (ADR 0011): los componentes se prueban por rol y texto. jsdom no calcula el contraste ni dibuja.
- **i18n** (ADR 0012): los textos en `en-GB` suelen ser más largos que en `es`; nada puede cortarse.
- **Una sola persona mantiene el proyecto.**

**Explicación para la autora.**
- *Token de diseño*: una variable con nombre (`--sona-color-text`) que guarda un valor (un color, un tamaño). Los componentes usan el nombre, nunca el valor: cambiar la paleta es cambiar los valores en un solo fichero.
- *Primitiva sin estilos* (*headless*): un componente que trae el comportamiento accesible (foco, teclado, roles ARIA) pero ningún aspecto visual. El aspecto lo pones tú con CSS. Es lo contrario de una librería "con tema" (Material, Fluent), que trae su propio aspecto.
- *Temas de contraste de Windows* (antes "alto contraste"): Windows sustituye los colores de todas las apps por una paleta del sistema. En CSS se detecta con `@media (forced-colors: active)`.

---

## Normativa de accesibilidad

| Norma | Qué es | ¿Obliga a Sona hoy? |
|---|---|---|
| **WCAG 2.2** (W3C, 2023) | Criterios técnicos de accesibilidad (A, AA, AAA). Pensada para la web, se aplica a software de escritorio con la guía WCAG2ICT. | Es una recomendación técnica, no una ley. **Es el objetivo de ingeniería de Sona: nivel AA como mínimo** (decisión de la autora). |
| **EN 301 549** (ETSI/CEN/CENELEC) | Norma europea de accesibilidad de las TIC. La cláusula 11 (software) reproduce los criterios de WCAG para software no web y añade requisitos propios (interoperabilidad con tecnologías de apoyo, respeto de las preferencias de la plataforma: colores, contraste, tamaño de letra). La v3.2.1 (2021, basada en WCAG 2.1) es la armonizada vigente. La **v4.1.1** (publicada el 2026-09-02) pasa a **WCAG 2.2 AA**; según la NDA irlandesa, su cita en el Diario Oficial de la UE se espera el **16-12-2026**. | No por sí misma: es el medio técnico para presumir conformidad con las leyes que la citan. |
| **Acta Europea de Accesibilidad** (Directiva (UE) 2019/882), aplicable desde el **28-06-2025**; en España, **Ley 11/2023**, de 8 de mayo | Obliga a los productos y servicios **que enumera su artículo 2**: hardware y sistemas operativos de uso general, terminales de pago y autoservicio, lectores electrónicos, comunicaciones electrónicas, acceso a servicios audiovisuales, transporte, banca, libros electrónicos "y su software específico" y comercio electrónico. Las microempresas que prestan **servicios** están exentas (art. 4.5); la exención no cubre productos. | **No.** Sona es una app de uso personal que no se comercializa, y una app de escritorio de uso general para arreglar música no figura entre los productos ni los servicios del artículo 2. |

**Si Sona se distribuyera algún día:** regalada o vendida como app de música, seguiría sin estar en la lista del artículo 2. Si se vendiera desde una **tienda web propia**, lo que entraría en el ámbito sería esa tienda (servicio de comercio electrónico), no la app, y una microempresa estaría exenta como prestadora de servicios. Esto es una lectura del texto de la Directiva, **no asesoramiento jurídico**: habría que revisarlo con la ley española vigente en el momento de distribuir.

**Consecuencia práctica:** adoptamos **WCAG 2.2 AA** (el nivel que exige la EN 301 549 v4.1.1 para software) más los requisitos de la cláusula 11 que tienen sentido en una app de escritorio: respetar el tema, el contraste y el tamaño de texto del sistema (D5, D6) y funcionar con el Narrador y NVDA. Con eso, si un día cambia el contexto, la base ya está hecha. Algunos criterios AAA se adoptan donde son baratos y útiles (contraste 7:1 en el modo de alto contraste, 2.3.3 animaciones por interacción).

---

## Pruebas realizadas (2026-12-06)

| # | Prueba | Resultado |
|---|---|---|
| 1 | Tailwind CSS 4.3.5 + `@tailwindcss/vite` 4.3.5 con Vite 8.4.1 y React 19.3.1; tokens en `@theme` apuntando a variables propias; paleta por defecto desactivada (`--color-*: initial`) | Compila. CSS de la prueba: **5,5 kB** (1,8 kB gzip), solo con las clases usadas. Sin CSS-in-JS ni `<style>` en tiempo de ejecución. |
| 2 | `@base-ui/react` 1.9.0 (AlertDialog, Tabs, Select) en jsdom 31 con Testing Library y `user-event` | **Pasa**: `alertdialog` con nombre y descripción accesibles, foco dentro al abrir, `Escape` cierra y **el foco vuelve** al botón; pestañas con flechas y `aria-selected`; selector por rol `combobox`/`option`. |
| 3 | `axe-core` 4.14.1 en jsdom sobre los componentes de la prueba 2 | 0 infracciones en lo correcto; detecta `button-name` en un botón solo con icono. **La regla de contraste de axe no funciona en jsdom** (no calcula estilos reales): el contraste se comprueba con un test propio (D9). |
| 4 | ESLint 10.16 + `eslint-plugin-jsx-a11y-x` 0.2.1 (configuración `strict`) | Funciona y detecta `alt-text`, `click-events-have-key-events` y `no-static-element-interactions`. El `eslint-plugin-jsx-a11y` original (6.10.2) solo declara compatibilidad hasta ESLint 9. |
| 5 | `eslint-plugin-better-tailwindcss` 4.11.0, regla `no-unknown-classes`, con la paleta por defecto desactivada | Marca como error `bg-red-500` (color fuera de los tokens) y clases inventadas. |
| 6 | Electron 45.6.1: `nativeTheme.themeSource = 'light' \| 'dark' \| 'system'` con tokens escritos con `light-dark()` | `prefers-color-scheme` y `light-dark()` siguen a `themeSource` **sin recargar**. El color resuelto se lee desde JS de dos formas: con una propiedad registrada (`@property … syntax: '<color>'`) o con un elemento sonda (`color: var(--x)` → `getComputedStyle(sonda).color`). Las dos devuelven `rgb(…)` correcto en cada tema. Con `system` sigue a Windows (este PC está en oscuro). |
| 7 | Electron 45.6.1: emulación de `forced-colors: active` (CDP) | Los colores propios del HTML se sustituyen por los del sistema (texto `CanvasText`, fondo `Canvas`) y **un borde `transparent` pasa a verse**. Con `forced-color-adjust: none` se conserva el color propio. **El `fill` de un SVG con atributo de color no se sustituye** y el Canvas tampoco: VexFlow y la cascada tienen que cambiar de colores ellos mismos (D5). |
| 8 | jsdom 31: `getComputedStyle(…).getPropertyValue('--x')` con reglas `:root` y `:root[data-theme=dark]` | Devuelve el valor de la regla que aplica: los atributos de `<html>` se pueden probar en jsdom. |
| 9 | Fuentes de Windows 11 en este PC | Segoe UI: Light (300), Semilight (350), Regular (400), Semibold (600), Bold (700), Black (900), con cursivas; Segoe UI Variable. **Segoe UI Symbol solo tiene Regular**. |

**No probado (queda para la implementación):** la barra de título y los diálogos nativos de Windows con `themeSource` forzado (la documentación de Electron solo garantiza menús y DevTools en Windows); un tema de contraste real de Windows (solo se emuló); si Chromium respeta el ajuste "Tamaño del texto" de Windows; `appearance: base-select` en el selector nativo; `local()` en `@font-face` con la CSP.

---

## Opciones consideradas

### 1. Cómo se escriben los estilos

| | A. CSS + CSS Modules + variables | **B. Tailwind CSS 4 + tokens propios** | C. shadcn/ui (Tailwind + componentes copiados) | D. MUI 9 | E. Mantine 9 | F. Fluent UI 9 |
|---|---|---|---|---|---|---|
| Aspecto impuesto | Ninguno | **Ninguno** (sin la paleta por defecto) | Uno neutro y reconocible, que hay que deshacer | Material Design, muy marcado | Propio, marcado | El de Windows/Microsoft |
| Encaje con un estilo propio de la autora | Total | **Total** | Bueno, retocando cada componente | Malo: se pelea con el tema | Medio | Malo |
| Accesibilidad de componentes complejos | Ninguna: hay que añadir primitivas | Ninguna: se combina con primitivas (tabla 2) | La de Radix o Base UI | Buena | Buena | Muy buena |
| Cómo genera el CSS | Estático | **Estático** | Estático | Emotion en tiempo de ejecución (`<style>` inyectados; choca con quitar `'unsafe-inline'`) | CSS estático + PostCSS | Griffel (CSS-in-JS) |
| Tokens accesibles desde JS (VexFlow, Canvas) | Variables CSS | **Variables CSS** (Tailwind 4 genera variables) | Variables CSS | Objeto de tema JS | Variables CSS | Tokens JS |
| Popularidad (descargas/semana) | — (incluido en Vite) | **`tailwindcss`: 195 M** | `shadcn`: CLI; usa Tailwind + Base UI/Radix | `@mui/material`: 15,9 M | `@mantine/core`: 4,2 M | 0,7 M |
| Demanda laboral | CSS sí; CSS Modules, menos visible | **Muy alta** (React + Tailwind es la combinación más pedida) | Alta (va con Tailwind) | Alta en empresa | Media | Baja fuera de Microsoft |
| React 19 | Sí | Sí | Sí | Sí | Sí (exige React ≥ 19.2) | Sí |
| Mantenimiento | Ninguna dependencia | Tailwind Labs despidió al 75 % de su equipo en enero de 2026; en septiembre de 2026 se unió a **Shopify**, que mantiene la licencia MIT | Código copiado: las correcciones no llegan solas | Activo | Activo | Activo |
| Coste para la autora | Escribir y nombrar cada clase | Aprender las clases de utilidad (pocos días para quien sabe CSS) | Lo de B + entender código generado | Aprender su sistema de temas | Ídem | Ídem |

**Elegida: B.** Es la más popular y demandada, no impone aspecto (la autora define el suyo), genera CSS estático (encaja con la CSP) y sus tokens son variables CSS, que llegan a VexFlow y al Canvas (D4). A (CSS Modules) encajaría igual de bien técnicamente y sin dependencias, pero pierde en práctica profesional y obliga a inventar nombres de clases para todo. C se descarta como base porque trae un aspecto ya decidido y código copiado que hay que mantener; sus componentes sirven como **referencia de cómo combinar Tailwind con Base UI**. D, E y F imponen una estética que choca con la de la autora.

### 2. Primitivas accesibles (diálogos, pestañas, menús, selectores…)

| | **A. Base UI 1.9** | B. Radix Primitives 1.8 | C. React Aria Components 1.23 | D. Solo HTML nativo |
|---|---|---|---|---|
| Quién | Equipo de Radix, Floating UI y MUI | WorkOS | Adobe | — |
| Accesibilidad | Patrones WAI-ARIA, foco y teclado completos (probado en jsdom, prueba 2) | Patrones WAI-ARIA, muy usada | **La más rigurosa**: probada con lectores de pantalla, i18n incorporada | La del navegador: muy buena en `button`, `input`, `select`, `dialog`; no hay pestañas ni menús |
| Estilos | Ninguno; estados en atributos `data-*` (encaja con las variantes de Tailwind) | Ninguno; atributos `data-state` | Ninguno; clases según estado | — |
| Popularidad | `@base-ui/react`: **33 M/semana**; **por defecto en shadcn/ui desde julio de 2026** | `@radix-ui/react-dialog`: 104 M/semana (sobre todo por shadcn); `radix-ui`: 30 M | 8,9 M/semana | — |
| Mantenimiento | 1.0 en diciembre de 2025, 1.9.0 en octubre de 2026: muy activo | 1.8.2 el 2026-12-04; ritmo más lento, según la comunidad | Activo | — |
| React 19 | Sí (peer `^19`) | Sí | Sí | — |
| API | Componentes compuestos (`Dialog.Root`, `Dialog.Popup`…) | Igual | Componentes y *hooks*; más verbosa | — |

**Elegida: A, con HTML nativo primero.** Base UI tiene accesibilidad sólida, no impone aspecto, es la base que hoy recomienda el ecosistema más demandado (shadcn/ui + Tailwind), está muy activa y funciona en jsdom. Radix es igual de válida, pero el ecosistema se está moviendo a Base UI. **React Aria es la opción con más garantías de accesibilidad**; pierde por popularidad y verbosidad, no por calidad. Como todas las primitivas quedan detrás de componentes propios en `src/renderer/src/ui/` (D2), cambiar de librería afectaría a esa carpeta y no a las pantallas. Lo dejo como pregunta para la autora (pregunta 2).

### 3. Dónde viven los tokens

| | **A. En CSS (fuente única), leídos desde JS cuando hace falta** | B. En TypeScript, generando el CSS | C. Duplicados en CSS y TS |
|---|---|---|---|
| Temas, contraste y tamaños | `light-dark()` y atributos en `<html>`: el navegador resuelve sin JS | Hace falta un paso de generación | — |
| VexFlow y Canvas | `readThemeColors()` resuelve el color real (prueba 6) | Directo | Directo |
| Riesgo | Ninguno nuevo | Paso de *build* más | Se desincronizan |

**Elegida: A.**

### 4. Catálogo de componentes

| | **A. Página de muestra dentro de la app** | B. Storybook 11 |
|---|---|---|
| Qué es | Una pantalla con todos los componentes, estados, temas y niveles | Una app aparte para desarrollar y documentar componentes |
| Entorno | El real (Electron, fuentes, `nativeTheme`, `window.sona`) | Un navegador; hay que repetir alias, *mocks* de `window.sona` e i18n |
| Coste | Una ruta y un fichero | Otra configuración de Vite que mantener (`@storybook/react-vite` 11.0.2 admite Vite 8) |
| Popularidad | — | `storybook`: 41 M/semana, muy valorado en ofertas de *front* |
| Extras | — | Complemento de accesibilidad (axe) y pruebas visuales |

**Elegida: A** (respondida por la autora: solo la página de muestra, sin Storybook; puede añadirse más adelante). Storybook aporta poco con una sola usuaria y una sola app, y la página de muestra prueba lo que importa en el entorno real (tema de Windows, fuentes, `nativeTheme`). Se reconsidera si se quieren pruebas de regresión visual.

---

## Decisión

### D1. Herramienta de estilos: Tailwind CSS 4

- Dependencias (`devDependencies`, las instala `front`): `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`, `prettier-plugin-tailwindcss@^0.8.1` (ordena las clases), `eslint-plugin-better-tailwindcss@^4.11.0`.
- El plugin se añade en `electron.vite.config.ts` → `renderer.plugins: [react(), tailwindcss()]`. Vitest no lo necesita: los tests no evalúan CSS.
- **Única forma de dar estilo** en el renderer: clases de Tailwind en el JSX y, para lo que no cabe en una clase, CSS en `src/renderer/src/styles/` (con `@apply` solo en casos justificados). **Prohibido:** CSS-in-JS, CSS Modules y colores literales en el código (D8).
- **La paleta por defecto de Tailwind se desactiva** (`--color-*: initial;`): solo existen las clases de los tokens de Sona (`bg-surface`, `text-muted`…). Lo mismo con radios y sombras: solo los de Sona.
- Las clases se escriben **completas** (`'bg-danger'`, no `` `bg-${tone}` ``), porque Tailwind las detecta leyendo el código. Las variantes de un componente se eligen con un objeto (`const tone = { primary: 'bg-accent …', danger: 'bg-danger …' }`). Se usa `clsx` para unir clases; **no** se añaden `tailwind-merge` ni `class-variance-authority`: los componentes solo aceptan `className` para colocarse en la página, no para cambiar su aspecto.

### D2. Componentes base: HTML nativo primero, Base UI para lo complejo

- Dependencia: `@base-ui/react@^1.9.0` (`dependencies`). Se importa por subruta (`@base-ui/react/dialog`) para que el *bundle* solo lleve lo usado.
- **Todos los componentes base viven en `src/renderer/src/ui/`** con nombres propios (`Button`, `Dialog`, `Tabs`…). Las pantallas importan de ahí, **nunca** de `@base-ui/react` (regla de ESLint, D8).

| Componente | Implementación | Notas de accesibilidad |
|---|---|---|
| Botón (principal, secundario, peligro, discreto) | `<button>` nativo | El de solo icono exige `label` (que pasa a `aria-label`) y muestra el texto en un *tooltip*. Estado "cargando" con `aria-busy` y texto, no solo un *spinner*. |
| Campo de texto | `<input>`/`<textarea>` nativos + `Field` propio (etiqueta, descripción y error con `useId` y `aria-describedby`) | Sin validación nativa (`noValidate`, ADR 0012 D2). Error con texto y `aria-invalid`, no solo en rojo. |
| Selector | `<select>` nativo (estilable con `appearance: base-select` en Chromium ≥ 135; **verificar** en la página de muestra). Base UI `Select` o `Combobox` solo si las opciones necesitan contenido rico o búsqueda (p. ej. buscar canción en P2) | El nativo funciona con el Narrador y el teclado sin código. |
| Casilla | `<input type="checkbox">` nativo con estilo | — |
| Interruptor | Base UI `Switch` (`role="switch"`) | Para ajustes que se aplican al momento. |
| Pestañas | Base UI `Tabs` | Flechas, Inicio/Fin y `aria-selected` (probado). |
| Tarjeta / fila de lista | HTML semántico (`<li>`, `<article>`), con **una** acción principal (enlace o botón con el título) y el resto de acciones en botones visibles o en un `Menu` | Sin elementos interactivos anidados; toda la fila puede ser clicable con el ratón, pero la acción accesible es el botón o enlace. |
| Aviso de error | En línea: `role="alert"` para errores nuevos, `role="status"` para estados. Transitorio: Base UI `Toast` (región `aria-live`) | Icono + texto; nunca solo color. Los avisos que piden una acción no desaparecen solos (WCAG 2.2.1). |
| Diálogo de confirmación | Base UI `AlertDialog` (probado); el diálogo normal, Base UI `Dialog` | Foco atrapado, `Escape`, el foco vuelve al botón que lo abrió; la acción destructiva no tiene el foco por defecto. |
| Etiqueta de procedencia del dato | `<span>` con icono + texto ("IA, por verificar", "Editado por mí", nombre de la fuente) | El texto lo dice todo; el color solo refuerza. |
| Más adelante | Base UI `Menu`, `Popover`, `Tooltip`, `Toolbar` (barra de P4), `Slider` (volumen), `NumberField` (tempo) | Se crean en `ui/` cuando los pida una pantalla. |

Reglas comunes:
- **Foco visible siempre**: `outline` de 2 px (3 px en alto contraste) con el token `focus-ring` y separación de 2 px, en `:focus-visible`. Nunca `outline: none` sin sustituto. Se usa `outline` (no `box-shadow`) porque sigue viéndose con los temas de contraste de Windows. Las barras fijas usan `scroll-padding` para no tapar el foco (WCAG 2.4.11).
- **Los textos no se cortan**: alturas con `min-height` (nunca `height` fija en controles), el texto parte línea en vez de usar puntos suspensivos. Solo se recortan **datos de la usuaria** largos (títulos en una lista), y entonces el texto completo debe poder leerse (al enfocar o en el detalle).
- **Iconos**: SVG en línea con `fill="currentColor"`/`stroke="currentColor"`, `aria-hidden="true"` si acompañan a un texto. Así siguen al color del texto, también con los temas de contraste.

### D3. Tokens: estructura y nombres (los valores los decide la autora)

**Dos capas en dos ficheros:**

1. `src/renderer/src/styles/tokens.css`: las variables `--sona-*`. **Es el único sitio del código con valores literales** de color, tamaño, radio o sombra. Los colores se escriben **en hexadecimal** dentro de `light-dark(claro, oscuro)` (lo exige el test de contraste, D9). Las variantes van en reglas sobre atributos de `<html>`: `:root[data-contrast="high"]`, `:root[data-text-size="150"]`, `:root[data-control-size="large"]`, `:root[data-motion="reduce"]`, `:root[data-font="…"]`, `:root[data-text-weight="bold"]`.
2. `src/renderer/src/styles/theme.css`: `@import 'tailwindcss'`, desactiva lo que viene por defecto y conecta los tokens con Tailwind con `@theme inline { --color-bg: var(--sona-color-bg); … }`. Así `bg-bg`, `text-muted`, `rounded-md`, `min-h-control`… usan los tokens.

**Hasta que la autora apruebe qué tono de su paleta va en cada token** (D11), `front` usa valores **provisionales en escala de grises** (sin tono, marcados `/* provisional */`) que cumplen los umbrales de D9. No son una decisión de estilo; se sustituyen cuando llegue la asignación (pregunta 1).

**Nombres** (lista cerrada; añadir uno es un cambio de esta ADR o de `docs/accesibilidad.md`):

| Grupo | Tokens `--sona-color-*` | Uso |
|---|---|---|
| Superficies | `bg`, `surface`, `surface-raised`, `surface-sunken` | Fondo de la app; paneles y tarjetas; diálogos y menús; campos y zonas hundidas |
| Texto | `text`, `text-muted`, `text-on-accent`, `text-on-danger` | — |
| Bordes | `border` (decorativo), `border-control` (límite de un control) | `border-control` cumple 3:1 |
| Acento | `accent`, `accent-hover`, `accent-active` | Acción principal, selección en listas |
| Estados | `danger`, `danger-surface`, `warning`, `warning-surface`, `success`, `success-surface`, `info`, `info-surface` | Avisos |
| Foco y selección | `focus-ring`, `selection` | — |
| Procedencia | `provenance-source`, `provenance-ai`, `provenance-user` | Siempre con texto |
| Partitura | `score-ink`, `score-bg`, `score-selection`, `score-draft-bg` (vista previa del borrador), `score-cursor` | VexFlow (D4) |
| Manos y voces | `hand-right`, `hand-left`, `voice-1`, `voice-2`, `note-active` | Cascada, teclado y modo Editar |
| Teclado y cascada | `key-white`, `key-black`, `key-border`, `waterfall-bg`, `waterfall-grid`, `metronome-beat` | Canvas (D4) |

> **Actualización 2026-12-06:** la lista se amplía con `hand-none`, `score-ink-muted` y `stage-text`, y `waterfall-bg` pasa a llamarse `stage-bg` (también sustituye a `--sona-fx-backdrop` de D13). Ver U3 en "Actualización 2026-12-06: asignación de la paleta".

| Grupo | Tokens | Notas |
|---|---|---|
| Tipografía | `--sona-font-ui`, `--sona-font-music-text`; tamaños `--sona-text-xs` … `--sona-text-2xl` **en `rem`**; interlineado `--sona-leading-*`; pesos `--sona-weight-normal`, `--sona-weight-strong`, `--sona-weight-heading` | Cuerpo de texto ≥ 1 rem; nada por debajo de 0,875 rem. Interlineado ≥ 1,5 en párrafos (WCAG 1.4.12). |
| Espaciado | `--spacing` de Tailwind (0,25 rem) | En `rem`: escala con el texto. |
| Tamaño de controles | `--sona-control-height`, `--sona-control-padding-x`, `--sona-control-gap`, `--sona-control-icon`, `--sona-target-min` | D6. |
| Radios | `--sona-radius-sm`, `-md`, `-lg`, `-full` | Valores: autora. |
| Bordes | `--sona-border-width` (fino), `--sona-border-width-strong` | En alto contraste, el fino pasa a 2 px. |
| Sombras | `--sona-shadow-raised`, `--sona-shadow-overlay` | Sutiles. En oscuro y en alto contraste, las superficies elevadas llevan también borde: la sombra nunca es lo único que separa. |
| Efectos de luz | `--sona-glow-accent`, `--sona-glow-focus`, `--sona-gradient-accent`, `--sona-gradient-surface` | D11. Solo decorativos. |
| Paleta de la autora | `--sona-palette-1` … `--sona-palette-10` | D11. Los componentes **no** los usan directamente: solo a través de los tokens con significado. |
| Iconos | `--sona-icon-stroke` | D12. |
| Capas (z-index) | `--sona-z-sticky`, `-overlay`, `-dialog`, `-popover`, `-toast`, `-tooltip` | Se usan con `z-(--sona-z-dialog)`; ningún `z-index` numérico suelto. |
| Movimiento | `--sona-duration-fast`, `-normal`, `-slow`, `--sona-ease-standard`, `--sona-ease-enter`, `--sona-ease-exit` | Suaves por defecto (propuesta para que la autora ajuste: 120, 200 y 320 ms; curvas de desaceleración, sin rebotes). Valen `0s` con movimiento reducido (D6). `--default-transition-duration` y `--default-transition-timing-function` de Tailwind apuntan a `normal` y `standard`, así que una clase `transition` ya respeta el ajuste. Solo se animan `opacity`, `transform`, colores y sombras; nunca el tamaño ni la posición de la maquetación. |

### D4. Colores para VexFlow, la cascada y el teclado

- `src/renderer/src/theme/colors.ts`:
  - `type ThemeColors` con los tokens de partitura, manos, voces, teclado y cascada, ya resueltos (`'rgb(…)'`) y con `forcedColors: boolean`.
  - `readThemeColors(root = document.documentElement): ThemeColors`: crea un elemento sonda oculto, le pone `color: var(--sona-color-…)` y lee `getComputedStyle(sonda).color` (prueba 6). Con `forced-colors: active` devuelve **colores del sistema** (`CanvasText`, `Canvas`, `Highlight`, `GrayText`), resueltos igual.
  - `useThemeColors()`: lee al montar y vuelve a leer cuando cambian `prefers-color-scheme`, `forced-colors` o los atributos `data-contrast` de `<html>` (`matchMedia` + `MutationObserver`). Devuelve un objeto estable mientras no cambie.
- **Las funciones de dibujo reciben `ThemeColors` como parámetro** y nunca leen CSS ellas mismas: VexFlow (`setStyle({ fillStyle, strokeStyle })` por nota, voz o selección) y el bucle de la cascada (que guarda los colores en una *ref*). Así se prueban con un objeto de colores de ejemplo, sin DOM (ADR 0011 D4).
- **Cambiar de tema o de contraste invalida el dibujo, no la maquetación**: se redibujan los sistemas visibles de la partitura (la caché de anchos por compás de la ADR 0003 sigue valiendo) y la cascada se repinta en el siguiente fotograma.
- **Nunca solo el color** (WCAG 1.4.1). Cada información que el color refuerza tiene otra señal:

| Información | Señal además del color | Quién concreta |
|---|---|---|
| Voz 1 / voz 2 (partitura) | Dirección de las plicas (`notacion-mvp.md` §3); en Editar, el selector de voz con texto y la voz activa en la barra de estado | Ya decidido |
| Mano derecha / izquierda (cascada y teclado) | Relleno distinto (MD sólido; MI con contorno y rayas), leyenda fija "MD"/"MI" ("RH"/"LH" en `en-GB`, abreviaturas de [`terminologia.md`](../musica/terminologia.md)) y, opcionalmente, rótulo de mano en las notas | Decidido el 2026-12-06 (U4) |
| Nota seleccionada | Caja de fondo `score-selection` detrás de la nota, no solo la nota coloreada | `front` |
| Borrador en vista previa | Fondo del rango + marca con texto ("Toma 3") en la franja | Ya decidido (ADR 0003) |
| Tecla pulsada | Cambio de relleno y una marca en la parte de abajo de la tecla | `front` |

- **Alternativas textuales** (WCAG 1.1.1, 4.1.2):
  - Cada sistema de la partitura es `role="img"` con `aria-label` ("Sistema 2, compases 5 a 8").
  - La **selección y el cursor se anuncian** en una región `aria-live="polite"` con la forma larga accesible del formateador musical (`terminologia.md` §1: "fa sostenido 4, negra, voz 1, mano derecha").
  - La edición con teclado (flechas para mover la selección y cambiar la altura, H-048) es la vía principal para quien no usa ratón.
  - La cascada y el teclado son `role="img"` con un `aria-label` fijo. Su contenido no se anuncia nota a nota (sería ruido); lo tocado queda en la partitura, que sí es accesible.
  - Leer la partitura entera con lector de pantalla queda **fuera del MVP**; el MusicXML exportado sirve para las herramientas especializadas.

### D5. Temas: claro, oscuro, alto contraste y temas de contraste de Windows

**Claro y oscuro (decidido: desde el MVP, por defecto el del sistema).**
- `ui.theme`: `system` | `light` | `dark` (por defecto `system`).
- `main` (`back`) lee `ui.theme` **antes de crear la ventana** (junto con `ui.locale`, ADR 0012 D3) y fija `nativeTheme.themeSource`. Con eso, `prefers-color-scheme` y `light-dark()` del renderer siguen al tema elegido **sin recargar** (prueba 6), y los menús contextuales y las DevTools también.
- **Sin destello al arrancar:** `BrowserWindow({ backgroundColor })` con el color de fondo del tema resuelto (`nativeTheme.shouldUseDarkColors`) y la ventana se sigue mostrando en `ready-to-show`. Los dos colores de fondo viven en `src/shared/ui/appearance.ts` (`WINDOW_BACKGROUND = { light, dark }`) y un test (proyecto `node`) comprueba que coinciden con `--sona-color-bg` de `tokens.css`. Con `nativeTheme.on('updated')` se llama a `setBackgroundColor`.
- En el renderer: `:root { color-scheme: light dark; }` y todos los colores con `light-dark()`. No hace falta un atributo de tema: el navegador ya resuelve el correcto. La variante `dark:` de Tailwind se permite, pero se evita (todo debe resolverse con tokens).
- **A verificar en la implementación** (`back`): si la barra de título y los diálogos nativos (`dialog.showMessageBox`, abrir y guardar ficheros) siguen a `themeSource` en Windows. Si no lo hacen, se acepta (siguen al tema de Windows) y se anota aquí.

**Modo de alto contraste propio (decidido).**
- `ui.contrast`: `system` | `high` | `standard` (por defecto `system`). Con `system` se activa si `@media (prefers-contrast: more)` se cumple.
- Es un **modificador sobre claro y oscuro**: `:root[data-contrast="high"]` redefine los mismos tokens con otro par `light-dark()`. Hay, por tanto, **cuatro juegos de valores** (claro, oscuro, claro de alto contraste, oscuro de alto contraste). Recomiendo los dos de alto contraste (pregunta 6): quien usa oscuro suele necesitar alto contraste en oscuro.
- Umbrales reforzados (D9): **texto 7:1** (WCAG 1.4.6, AAA), límites de controles y foco 4,5:1, **todos los controles con borde** visible, foco de 3 px, sin texto sobre imágenes ni degradados.

**Temas de contraste de Windows (`forced-colors: active`).** Se respetan siempre, por encima de `ui.contrast`:
- **No se anulan**: nada de `forced-color-adjust: none` salvo en la vista previa de colores de la página de muestra.
- Se comprueba que todo control tenga borde (un borde `transparent` se vuelve visible, prueba 7), que el foco use `outline` y que los iconos usen `currentColor`. Los estados que dependen de un fondo de color (pestaña activa, opción elegida) llevan además un borde, un subrayado o un icono. Tailwind tiene la variante `forced-colors:` para los retoques.
- **VexFlow y Canvas no se adaptan solos** (prueba 7): `readThemeColors()` devuelve colores del sistema y las señales sin color de D4 (relleno rayado frente a sólido, plicas, letras, cajas de selección) pasan a ser las que distinguen manos y voces. En este modo, **las dos manos se dibujan en el mismo color** (`CanvasText`), diferenciadas por el relleno.
- `main` expone `nativeTheme.shouldUseHighContrastColors`/`inForcedColorsMode` solo si el renderer lo necesita; en principio basta con la *media query*.

### D6. Apariencia ajustable: texto, fuente, controles y movimiento

Todos los ajustes forman un bloque **"Apariencia y accesibilidad"** en Ajustes (P7), con su ticket aparte. Esta ADR deja el mecanismo y la página de muestra permite probar todas las combinaciones.

| Clave (tabla `settings`) | Valores | Por defecto | Se aplica como |
|---|---|---|---|
| `ui.theme` | `system` \| `light` \| `dark` | `system` | `nativeTheme.themeSource` (D5) |
| `ui.contrast` | `system` \| `high` \| `standard` | `system` | `data-contrast` (resuelto) |
| `ui.textSize` | `100` \| `125` \| `150` \| `175` \| `200` | `100` | `data-text-size` |
| `ui.textWeight` | `normal` \| `bold` | `normal` | `data-text-weight` |
| `ui.font` | `segoe` \| `atkinson` \| `lexend` | `segoe` | `data-font` |
| `ui.controlSize` | `compact` \| `normal` \| `large` | `normal` | `data-control-size` |
| `ui.motion` | `system` \| `reduce` \| `normal` | `system` | `data-motion` (resuelto) |
| `ui.textSpacing` | `normal` \| `wide` | `normal` | `data-text-spacing` (añadido en SONA-44; ver "Trabajo futuro: espaciado del texto") |

**Tamaño de texto.** `html { font-size: calc(100% * var(--sona-text-scale)); }`, con `--sona-text-scale` de 1 a 2 según `data-text-size`. Como texto, espaciado y controles van en `rem`, **toda la interfaz escala a la vez** sin romper las proporciones. Llegar al 200 % cubre WCAG 1.4.4 (cambio de tamaño del texto) dentro de la propia app.
- Al 200 % con la ventana mínima (960 × 600) quedan unos 480 × 300 px CSS: la navegación y las pantallas deben **reorganizarse** (barra lateral plegada a iconos con nombre accesible, columnas que pasan a una) sin *scroll* horizontal en las pantallas de texto (WCAG 1.4.10). La partitura, la cascada y el teclado están exentos por ser contenido bidimensional, pero siguen siendo usables con *scroll*. **Esto es un requisito de SONA-23** (armazón).
- **Qué no escala:** la partitura (VexFlow) tiene su propio zoom y su texto musical va proporcional al pentagrama (y a la caché de maquetación de la ADR 0003). Los **rótulos del teclado y la cascada** (nombres de nota) sí escalan: el dibujo lee el tamaño de fuente calculado de `<html>`.
- A verificar en la página de muestra: si Chromium respeta "Tamaño del texto" de Windows (Accesibilidad). El escalado de pantalla de Windows (125 %, 150 %…) sí lo respeta, a través de `devicePixelRatio`.

**Grosor del texto.** Es un **interruptor** (normal/negrita), no una escala: con Segoe UI hay pesos 400, 600 y 700 (prueba 9), y más niveles no se distinguirían. `normal` → cuerpo 400, énfasis 600, títulos 600. `bold` → cuerpo 600, énfasis 700, títulos 700. Las fuentes alternativas (abajo) cubren esos pesos. Segoe UI Symbol solo tiene Regular: las alteraciones en negrita las engrosa Chromium de forma sintética. Se acepta si se ve bien en la página de muestra.

**Fuente pensada para la dislexia (decidido: Segoe UI, Atkinson Hyperlegible Next y Lexend; OpenDyslexic no se incluye).**
- **Evidencia, sin vender de más:** los estudios no encuentran una mejora fiable de la lectura con fuentes "para dislexia". OpenDyslexic no mejoró la velocidad ni la precisión frente a Arial y Times (Wery y Diliberto, 2017), y un metaanálisis de 2026 de 15 estudios no halla un efecto consistente de estas fuentes (Azzarello et al., *Annals of Dyslexia*). Las guías (British Dyslexia Association; Dyslexia Scotland) recomiendan fuentes sin remates claras y espaciado generoso, y recuerdan que **es cuestión de preferencia personal**. Por eso el ajuste se llama **"Fuente"** y no promete nada: ofrece alternativas para quien lea mejor con ellas.
- **Candidatas** (todas con licencia SIL OFL 1.1, compatible con distribuirlas dentro de la app; paquetes de Fontsource):
  - **Atkinson Hyperlegible Next** (Braille Institute, 2025): diseñada para distinguir letras parecidas (l/I/1, b/d). Variable, pesos 200–800. `@fontsource-variable/atkinson-hyperlegible-next` 5.3.0. Sin nombre reservado.
  - **Lexend**: pensada para reducir la carga visual, con espaciado amplio. Variable, 100–900. `@fontsource-variable/lexend` 5.3.0. Sin nombre reservado.
  - **OpenDyslexic** (**no se incluye**; queda como posible añadido si la autora la pide): la más conocida por su nombre, con evidencia nula; solo pesos 400 y 700. `@fontsource/opendyslexic` 5.3.0. **Tiene nombre reservado ("OpenDyslexic")**: si un día se añade, se usan sus ficheros tal cual, **sin generar subconjuntos propios** (con la OFL, un subconjunto es una versión modificada y no podría llamarse igual).
- **Empaquetado:** `dependencies` de `front`; se importan solo los subconjuntos `latin` y `latin-ext` en `woff2` (bastan para `es` y `en-GB`), con `font-display: block`. Van dentro del paquete y se cargan desde `app://` (CSP `font-src 'self'`): **ninguna descarga en tiempo de ejecución**. Peso orientativo: 40–60 kB por fuente variable y subconjunto; unos 150–250 kB en total. Los créditos y las licencias van en "Acerca de" (SONA-33) y en los avisos de terceros del instalador.
- **Alteraciones:** se crea una familia propia que solo cubre los símbolos musicales y sale de Segoe UI Symbol:
  `@font-face { font-family: 'Sona Accidentals'; src: local('Segoe UI Symbol'); unicode-range: U+266D-266F, U+1D12A-1D12B; }`
  `--sona-font-ui` y `--sona-font-music-text` empiezan por `'Sona Accidentals'` y siguen con la fuente elegida. Así ♯ ♭ ♮ 𝄪 𝄫 salen **siempre** de Segoe UI Symbol, todos con el mismo diseño, y las letras salen de la fuente elegida. Esto **precisa la ADR 0012 D8** (`.music-text` pasa a ser `font-family: var(--sona-font-music-text)`). A verificar: que `local()` funcione con la CSP actual.
- **La fuente no afecta a VexFlow** (ni a los textos sobre el pentagrama de la F3: cifrado, tempo, "Con pedal"): la partitura mantiene su tipografía para que su maquetación y la del MusicXML exportado no dependan de un ajuste de lectura. Sí afecta a la cascada y al teclado (rótulos) y a toda la interfaz, incluida la ficha (acordes, letra).
- Las métricas cambian entre fuentes (Lexend es más ancha): por eso nada lleva ancho fijo (D2), y la página de muestra y la comprobación manual (D9) recorren las tres fuentes.

**Tamaño de los controles (decidido; se aplica a todos los controles).**
- Lo que pidió la autora fue "botones", pero **recomiendo que el ajuste sea "Tamaño de los controles"** y se aplique a botones, campos, selectores, casillas, interruptores, pestañas y filas de lista: un botón grande junto a un campo pequeño se ve roto y la zona clicable debe crecer igual en todos (pregunta 7).
- Tokens por nivel (valores orientativos al 100 % de texto; los finos, en la página de muestra):

| Nivel | `--sona-control-height` (mínima) | `--sona-control-padding-x` | `--sona-control-icon` |
|---|---|---|---|
| `compact` | 2 rem (32 px) | 0,75 rem | 1 rem |
| `normal` | 2,5 rem (40 px) | 1 rem | 1,25 rem |
| `large` | 3 rem (48 px) | 1,25 rem | 1,5 rem |

- `--sona-target-min: 24px` (en **px**, no en `rem`): ningún objetivo clicable baja de 24 × 24 px en ningún nivel (WCAG 2.5.8). Las casillas, interruptores e iconos pequeños amplían su zona clicable hasta ese mínimo.
- Por defecto `normal`. La **barra de transporte de P4** (Grabar, Reproducir, Parar, metrónomo) usa siempre **un nivel más** que el elegido, porque se usa desde el piano, a distancia.
  - **Precisión (2026-12-25, SONA-60):** se marca con `data-controls="larger"`. Sobre `large` usa un cuarto tamaño, solo para esta barra: 3,5 rem de alto, 1,5 rem de relleno e icono de 1,75 rem.
- Se combina con el texto **multiplicando**: los tamaños de control van en `rem` y escalan con el texto, y como son `min-height` (no `height`), el texto nunca se sale. Combinaciones posibles: 5 tamaños de texto × 3 de control × 3 fuentes × 2 grosores × 2 idiomas.

**Movimiento (decidido: "Reducir animaciones" además de `prefers-reduced-motion`).**
- `ui.motion`: `system` (sigue a "Efectos de animación" de Windows vía `prefers-reduced-motion`), `reduce` o `normal`. El renderer resuelve el efectivo y pone `data-motion="reduce"` o `"normal"` en `<html>`.
- CSS: con `data-motion="reduce"`, `--sona-duration-*` valen `0s` y `scroll-behavior: auto`. Como todas las transiciones usan esos tokens, no hace falta tocar componente a componente. Las variantes `motion-safe:`/`motion-reduce:` de Tailwind siguen solo al sistema, así que **no se usan** (regla de lint, D8).
- JS: `useReducedMotion()` (en `src/renderer/src/theme/`) devuelve el valor efectivo para lo que se anima con JS (desplazamientos, Canvas).
- **Decorativo** (se quita): transiciones de paneles y diálogos, desvanecidos, desplazamientos suaves, *spinners* animados (pasan a texto "Cargando…").
- **Funcional** (no se quita; se sustituye por una versión sin movimiento continuo). Es una propuesta y la decide la autora (pregunta 8):

| Elemento | Normal | Con movimiento reducido (recomendación) |
|---|---|---|
| Cascada de notas | Las notas suben o caen de forma continua, en el modo de cascada elegido (D13) | **Se mantiene**, porque es la función: avisa de lo que viene. La cascada mágica pasa a la **simple** (D13) y se puede elegir "sin animación" (solo el teclado iluminado). |
| Cursor de reproducción | Avanza de forma continua | Avanza **a saltos, por tiempo** |
| Desplazamiento de la partitura | Continuo o suave | **Salta por sistema** (pasar página), sin animación |
| Metrónomo visual | Indicador que late | Indicador que cambia de estado (número de tiempo 1-2-3-4) sin desvanecido |
| Teclado | Tecla iluminada | Igual (es un cambio de color, no movimiento) |

- WCAG: 2.3.3 (AAA, animación por interacción) se cumple con el ajuste. 2.2.2 (pausar, detener, ocultar) se cumple porque la cascada y el cursor solo se mueven mientras se toca o se reproduce, y Parar los detiene. **2.3.1**: nada parpadea más de 3 veces por segundo en un área grande. El indicador del metrónomo es pequeño y no destella a pantalla completa, porque a 180 bpm o más daría 3 destellos por segundo.

**Persistencia y aplicación sin destello.**
- Contrato IPC (ADR 0008), dominio `appearance`, mismo patrón que `i18n` (ADR 0012 D4): `appearance:getSettings` y `appearance:setSettings` (entrada parcial con `z.strictObject`, salida `AppearanceSettingsSchema` en `src/shared/ui/appearance.ts` con las siete claves). Lo implementa `back`, coordinado con `front` porque es `src/shared/`.
- `main` lee las claves al arrancar (antes de crear la ventana), aplica `themeSource` y `backgroundColor`, y al cambiar `ui.theme` actualiza `themeSource` en el momento.
- Renderer, en `bootstrap` (`main.tsx`): pide `appearance:getSettings` **en paralelo** con `i18n:getSettings`, llama a `applyAppearance(document.documentElement, settings)` (pone los `data-*`) y espera a que esté cargada la fuente elegida (`document.fonts.load`, con un límite de 300 ms) **antes del primer `render`**. La ventana solo se muestra en `ready-to-show` con el fondo correcto, así que no hay destello ni de tema ni de tamaño.
- Si la lectura falla, valores por defecto (como con el idioma).

### D7. Página de muestra (no Storybook)

- Pantalla `UiCatalog` en `src/renderer/src/dev/`, accesible **solo en desarrollo** (`import.meta.env.DEV`; no entra en la app empaquetada) desde la navegación de SONA-23 o con un atajo.
- Muestra cada componente de D2 en todos sus estados (normal, *hover*, foco, deshabilitado, error, cargando), los colores musicales sobre sus fondos (un trozo de cascada, teclado y un compás de VexFlow cuando exista) y **la tabla de contrastes** calculada en vivo (D9).
- **Claro y oscuro uno al lado del otro**, sin cambiar el tema global: cada mitad lleva `color-scheme: light` o `color-scheme: dark`, y `light-dark()` se resuelve por elemento.
- Selectores locales (no se guardan) para contraste, tamaño de texto, grosor, fuente, tamaño de controles, movimiento e idioma, que cambian los `data-*` de `<html>`: sirve para recorrer las combinaciones a mano. Al salir de la página se vuelven a aplicar los últimos ajustes guardados (SONA-42: vista previa del almacén de apariencia del renderer). Al salir de la página se vuelven a aplicar los últimos ajustes guardados (SONA-42: vista previa del almacén de apariencia del renderer).

### D8. Reglas de lint

En `eslint.config.mjs` (`front`, bloque del renderer):

- **`eslint-plugin-jsx-a11y-x`** (bifurcación de `eslint-plugin-jsx-a11y` mantenida por eslint-community, compatible con ESLint 10; prueba 4) con la configuración `strict`. Si el original publica soporte para ESLint 10, se puede volver a él.
- **`eslint-plugin-better-tailwindcss`** con `entryPoint: 'src/renderer/src/styles/theme.css'`: `no-unknown-classes` (solo existen las clases de los tokens; prueba 5) y `no-restricted-classes` para `motion-safe:*`, `motion-reduce:*`, `z-<número>` y colores arbitrarios (`bg-[#…]`, `text-[#…]`). El orden de las clases lo pone `prettier-plugin-tailwindcss`, no ESLint.
- `no-restricted-imports`: `@base-ui/react`, `@base-ui/react/*` y `lucide-react` solo dentro de `src/renderer/src/ui/` (las pantallas usan `Icon` y los componentes de `ui/`).
- En el bloque **único** de `no-restricted-syntax` del renderer (el comentario de `eslint.config.mjs` explica por qué es uno solo): literales de color hexadecimal o `rgb(` en `.ts`/`.tsx` (`Literal[value=/^#[0-9a-fA-F]{3,8}$/]`), salvo en los tests de colores. Los colores se piden por token.
- Cada regla nueva lleva su test, como las de la ADR 0010 D7 y la ADR 0012 D7.

### D9. Verificación continua de la accesibilidad

**Automática (CI, `npm run test` y `npm run lint`):**

| Qué | Cómo |
|---|---|
| Reglas estáticas | ESLint (D8) |
| Infracciones en el DOM | `axe-core` (`devDependencies`, ^4.14.1) con una ayuda propia `expectNoAxeViolations(container)` en `src/renderer/src/test/axe.ts`, usada en el test de **cada componente de `ui/` y de cada pantalla** (en sus estados principales: vacío, con datos, error, diálogo abierto). Se usa `axe-core` directamente en lugar de `vitest-axe` (0.1.0, sin cambios desde enero de 2025): es una dependencia menos y la ayuda ocupa diez líneas. |
| Teclado y foco | Tests con `user-event`: cada componente se alcanza con Tab, se usa con Enter/Espacio/flechas, `Escape` cierra, el foco vuelve a su sitio y no se queda atrapado. |
| **Contraste de los tokens** | `src/renderer/src/styles/contrast.test.ts` lee `tokens.css`, resuelve las referencias a `var(--sona-palette-N)`, saca los pares `light-dark()` de cada juego (claro, oscuro, claro de alto contraste, oscuro de alto contraste) y comprueba una lista de pares texto/fondo con la fórmula de luminancia de WCAG (código propio, unas 20 líneas). Si un token comprobable no es hexadecimal ni una referencia a la paleta, el test falla. Si hay texto sobre un degradado, el par se comprueba contra **cada extremo** del degradado. |
| Distinción de manos con daltonismo | En el mismo test: se simulan protanopía, deuteranopía y tritanopía (matrices de Machado et al., 2009) y se exige una distancia mínima entre `hand-right` y `hand-left`, y entre `voice-1` y `voice-2` (en OKLab; el umbral lo fijan `musicologo` y `producto` con la paleta de la autora). Es un refuerzo: la distinción principal no es el color (D4). |
| Coherencia del fondo de la ventana | Test `node` de `WINDOW_BACKGROUND` frente a `tokens.css` (D5). |
| Tablas de traducción | Los textos se ven en los dos idiomas porque los tests usan el catálogo real (ADR 0012 D13). |

Umbrales del test de contraste:

| Par | Estándar (AA) | Alto contraste |
|---|---|---|
| Texto normal (`text`, `text-muted`, `text-on-*`, `accent` usado como texto) sobre su fondo | 4,5:1 | **7:1** |
| Texto grande (≥ 1,5 rem o ≥ 1,2 rem en negrita) | 3:1 | 4,5:1 |
| `border-control`, `focus-ring` y estados sobre su fondo (WCAG 1.4.11) | 3:1 | 4,5:1 |
| `hand-*`, `voice-*`, `note-active`, `score-ink`, `score-cursor` sobre `waterfall-bg`/`score-bg`/`key-*` | 3:1 | 4,5:1 |

> **Actualización 2026-12-06:** la última fila se precisa (pares por fondo, escenario oscuro y teclado en alto contraste medido por la marca en tinta) y el par `voice-1`/`voice-2` sale de la comprobación de daltonismo. Ver U5.

**Manual (lista de comprobación en `docs/accesibilidad.md`, al cerrar cada ticket de interfaz):**
- Todo el flujo **solo con teclado**, con el foco visible en todo momento.
- **Narrador** de Windows y **NVDA**: nombres, roles, estados y avisos (`role="alert"`, *toasts*, selección en la partitura).
- **Tema de contraste de Windows** (Configuración → Accesibilidad → Temas de contraste), en claro y en oscuro.
- Los cinco tamaños de texto × tres tamaños de control en `es` y `en-GB` (en la página de muestra y en la pantalla del ticket), y las tres fuentes en el tamaño mayor: nada se corta ni se solapa.
- Escalado de pantalla de Windows al 150 % y zoom del texto de Windows.
- "Efectos de animación" desactivados en Windows y `ui.motion = reduce`.
- Lectura **a distancia desde el piano** (P4): los controles de transporte y el estado de grabación se distinguen desde la banqueta.

### D10. Documento de criterios de accesibilidad

Se crea **`docs/accesibilidad.md`** (lo redacta `arquitecto` cuando se acepte esta ADR, y lo revisa `producto`): los criterios WCAG 2.2 AA que aplican a Sona traducidos a reglas concretas, la lista de comprobación manual de D9 y la "definición de hecho" de accesibilidad que se aplica a **todos los tickets de interfaz** (los de `front` la citan en su descripción). Esta ADR fija el mecanismo; ese documento es la guía de uso diario.

### D11. La paleta de la autora: escalas, efectos de luz y radios

> **Actualización 2026-12-06:** la autora ya ha decidido qué tono va en cada token. Ver U1 y "Colores por rol" en [`estilo-visual.md`](../producto/estilo-visual.md).

**Qué decide quién.** El mecanismo es de esta ADR. Qué tono va en cada token lo decide **la autora**, con propuestas de `producto` (interfaz) y `musicologo` (manos, voces y partitura), comprobadas con el test de D9.

**Paleta en tres capas:**
1. `--sona-palette-1` … `--sona-palette-10`: los diez colores de `estilo-visual.md`, tal cual, en hexadecimal. Son los mismos en los dos temas.
2. Los **tokens con significado** de D3 (`accent`, `text-on-accent`, `focus-ring`, `hand-right`…) apuntan a un color de la paleta, distinto en cada tema si hace falta: `--sona-color-accent: light-dark(var(--sona-palette-4), var(--sona-palette-9));` (ejemplo de sintaxis, **no una propuesta de valores**). La tabla de contraste de `estilo-visual.md` ya muestra el patrón: los morados oscuros sirven como acento sobre fondo claro, y el rosa y los azules claros sobre fondo oscuro.
3. Los componentes solo usan la capa 2.

**Tonos derivados** (fondo sutil de un aviso, *hover*, selección, foco). Se usan dos vías, sin salirse de la paleta:
- **Mezcla con el fondo** en CSS, para lo que no lleva texto encima y no transmite información: `color-mix(in oklch, var(--sona-palette-8) 12%, var(--sona-color-bg))`. El tono es el de la paleta, solo más cerca del fondo. Sirve para fondos de *hover*, brillos y degradados.
- **Valores calculados y escritos en hexadecimal**, para todo lo que el test de contraste debe comprobar (fondos con texto encima, bordes de controles, estados). Un script de ayuda (`scripts/palette.mjs`, con `colorjs.io` como `devDependency`) genera, para un color de la paleta, una escala de claridad en OKLCH **manteniendo su tono y su croma** (p. ej. 10 pasos del 97 % al 15 % de claridad) e imprime cada paso con su contraste frente a los fondos de los dos temas. `producto` usa esa tabla para proponer a la autora qué paso va en cada token; el valor elegido se copia a `tokens.css` y el test lo valida. Así nunca aparece un color que no venga de la paleta.

**Efectos de luz** (brillos, degradados, resplandor):
- `--sona-glow-accent` y `--sona-glow-focus`: `box-shadow` difusas con un color de la paleta mezclado con transparencia. `--sona-gradient-accent` y `--sona-gradient-surface`: degradados entre tonos contiguos de la paleta (p. ej. del 1 al 3, o del 8 al 10).
- Son **siempre decorativos**: nunca la única señal de un estado. El foco se ve por su `outline` (D2); el resplandor solo lo acompaña.
- Texto sobre un degradado: solo si el par pasa el test contra los dos extremos (D9).
- **Alto contraste** (`data-contrast="high"`): `--sona-glow-*` y `--sona-gradient-*` valen `none` y las sombras se sustituyen por bordes de `--sona-border-width-strong`.
- **`forced-colors`**: Chromium ya quita las `box-shadow`; los degradados se anulan de forma explícita con la variante `forced-colors:` de Tailwind (`bg-none`) y se comprueba en un tema de contraste real.
- **Movimiento reducido**: los brillos no se animan (sin pulsos ni "respiración").
- Rendimiento en P4: nada de `filter: blur()` ni de `backdrop-filter` sobre la cascada o la partitura mientras se toca; los efectos son para la interfaz, no para el bucle de 60 fps.

**Radios y bordes:** `--sona-radius-sm/md/lg/full` y `--sona-border-width` (fino, 1 px). Valores de la autora; en alto contraste el radio se mantiene y el borde pasa a 2 px.

### D12. Iconos: Lucide

| | **Lucide** (`lucide-react` 1.88) | Phosphor (`@phosphor-icons/react` 2.1) | Tabler (`@tabler/icons-react` 3.55) |
|---|---|---|---|
| Trazo fino configurable | **Sí**: `strokeWidth` continuo, y `absoluteStrokeWidth` para que no engorde al escalar | Por pesos fijos (`thin`, `light`, `regular`…) | Sí: `stroke` continuo |
| Estilo | Lineal, rejilla de 24 px, terminaciones redondeadas (encaja con "finos y redondeados") | Seis pesos, muy completo | Lineal, parecido a Lucide |
| Licencia | ISC | MIT | MIT |
| Popularidad | **147 M/semana** (la de shadcn/ui) | 8,4 M | 5,9 M |
| Tamaño | Cada icono se importa por separado (< 1 kB) | Igual | Igual |
| React 19 | Sí | Sí | Sí |

**Elegida: Lucide.** Es la más usada, tiene trazo configurable y su estilo es el que pide la autora. Tabler sería un sustituto directo si faltan iconos.

- Componente `Icon` en `src/renderer/src/ui/Icon.tsx`: recibe el icono de Lucide, aplica `strokeWidth` desde `--sona-icon-stroke` (propuesta: 1,5 en normal, 2 con texto en negrita o en alto contraste, para que no desaparezca) y `absoluteStrokeWidth`, el tamaño desde `--sona-control-icon` y el color con `currentColor` (así funciona con `forced-colors`).
- **Accesibilidad:** el icono que acompaña a un texto lleva `aria-hidden="true"`, que `Icon` pone siempre. El botón de solo icono exige `label` (D2), que pasa a `aria-label` y se muestra en un *tooltip*. Ningún icono transmite información sin texto o sin nombre accesible.
- Iconos que Lucide no tenga (metrónomo, manos, voces, pedal): SVG propios con la misma rejilla de 24 px, trazo y `currentColor`, en `src/renderer/src/ui/icons/`.
- Dependencia: `lucide-react` (`dependencies`).

### D13. Efectos de luz en la cascada: modos y límites

La autora describe en [`estilo-visual.md`](../producto/estilo-visual.md) ("Efectos de luz") tres **modos de la cascada**: sin animación (no se muestran notas), cascada simple (rectángulos con poca decoración) y una cascada con chispas, resplandores y estelas cuando toca y las notas suben (nombre provisional "cascada mágica"; **el nombre lo decide ella**). Esta ADR fija cómo encaja con los tokens y los ajustes de apariencia. **El ajuste del modo y su sitio en P4 no son de esta ADR**: la cascada es de la ADR 0003 (D4, Canvas 2D y `hotState`) y la grabación de la ADR 0004. Lo recogerá la ADR o el ticket del espacio de trabajo P4 (nota abajo).

**Cuándo se usa cada modo.** El modo elegido es una preferencia; el que se dibuja es el **efectivo**, el más sencillo que permitan los ajustes de accesibilidad:

| Condición | Modo efectivo |
|---|---|
| Elegido "sin animación" | Sin animación (teclado iluminado) |
| Movimiento reducido (D6) | Como mucho, **simple** |
| Alto contraste (`data-contrast="high"`) | Como mucho, **simple**, con relleno sólido o rayado por mano y sin resplandores |
| `forced-colors: active` | **Simple** con colores del sistema y relleno por mano (D5) |
| Rendimiento insuficiente (abajo) | Baja a **simple** sola y lo indica una vez, sin interrumpir |
| Al reproducir (notas que caen) | Simple; la decoración es solo para lo que la usuaria toca (decisión de la autora: "cuando toca y las notas suben") |

La cascada mágica es **solo decoración**. Toda la información (qué nota, qué mano, cuándo) está ya en la simple: quitar los efectos nunca quita información.

**Tokens** (en `tokens.css`, colores a partir de la paleta de la autora, D11):
- `--sona-fx-glow-1` … `--sona-fx-glow-n`: los colores de resplandor y estela, que apuntan a `--sona-palette-*` (el degradado de cian a morado de la referencia sale de ahí). El orden y cuáles se usan los decide la autora.
- `--sona-fx-spark`: color de las chispas (normalmente el más claro).
- `--sona-fx-glow-radius`, `--sona-fx-trail-length`, `--sona-fx-intensity` (0–1): tamaño del halo, longitud de la estela e intensidad general.
- `--sona-fx-backdrop`: fondo de la cascada mágica. Los efectos de luz aditivos lucen sobre fondo oscuro y apenas se ven sobre blanco: **pregunta para la autora** (respuestas, punto 13) si la cascada tiene fondo oscuro también en el tema claro. **Actualización 2026-12-06:** respondida (escenario oscuro siempre); este token se sustituye por `stage-bg` (U2, U3) y los efectos se asignan por registro (U7).
- En alto contraste y con movimiento reducido, `--sona-fx-intensity: 0` (refuerzo en CSS de lo que ya hace la tabla).
- `readThemeColors()` (D4) añade un grupo `fx` con estos valores resueltos; el dibujo los recibe como parámetro, igual que los colores de las manos.

**Destellos (WCAG 2.3.1, "tres destellos o por debajo del umbral").** Tocar rápido (trinos, trémolos) puede dar más de tres notas por segundo, así que la regla no puede depender de cuánto se toque:
- Nada ocupa la pantalla entera ni el fondo de la cascada: **sin destellos de fondo por nota**. Las chispas y halos son locales a la tecla (el área total que cambia a la vez queda muy por debajo de la "zona segura" de WCAG, un cuarto de un campo de 10° de visión, unos 341 × 256 px a 1024 × 768).
- La luminosidad de los halos sube y baja con **ataque y caída suaves** (≥ 150 ms; sin cambios bruscos de claro a oscuro), y los halos de notas repetidas en la misma tecla se **funden** en uno sostenido en lugar de volver a encenderse.
- **Rojo saturado**: los tonos rosados más saturados de la paleta (`#F72585`, `#B5179E`) no se usan para halos grandes ni que parpadeen; quedan para detalles pequeños. Lo comprueba la página de muestra con una toma de prueba de notas rápidas.
- Se revisa con la toma de prueba a 10 notas por segundo en la misma zona del teclado.

**Rendimiento (Canvas 2D, ADR 0003 D4).**
- **La entrada MIDI nunca espera al dibujo**: el manejador de mensajes solo escribe en `hotState` (ADR 0003/0004). Los efectos viven en el bucle de `requestAnimationFrame` y no añaden latencia. El presupuesto de la ADR 0003 se mantiene: de la tecla a la cascada, menos de 1 fotograma.
- **Presupuesto**: los efectos usan como mucho **4 ms por fotograma** (de los 16,7 ms de 60 fps) en el PC de la autora, con **300 partículas vivas** como máximo, reservadas de antemano (sin crear objetos en cada fotograma).
- Técnica: los halos son *sprites* pintados una vez por color en un `OffscreenCanvas` (degradado radial) y se componen con `globalCompositeOperation = 'lighter'`. **Nada de `shadowBlur` ni de `filter: blur()`** por nota, que son caros. Las estelas se pintan como trazos con opacidad decreciente.
- **Degradación automática**: si la media de un segundo supera los 16,7 ms por fotograma, primero se reducen las partículas y después se baja a simple.
- Se mide en el *spike* S1 o en el ticket de la cascada (no en SONA-5), con el teclado entero sonando.
- **Vídeo MP4 (F4)**: el mismo código dibuja fotogramas (ADR 0003). Si el vídeo usa la cascada mágica se decidirá en la F4.

**Nota para la ADR o el ticket del espacio de trabajo (P4):** el modo de cascada es un **ajuste de la cascada en P4** (no del bloque "Apariencia y accesibilidad"), con su valor por defecto y su persistencia (p. ej. `workspace.waterfallMode` en `settings`). Las reglas de "modo efectivo" de arriba son obligatorias para ese ajuste.

> **Precisión (2026-12-26, SONA-81).** Código: `src/renderer/src/waterfall/` (`magic.ts`, lo que se mueve; `strands.ts`, la forma de las hebras; `drawMagic.ts`, el dibujo; `pace.ts`, el rendimiento).
> - **Modo efectivo:** la mágica solo se dibuja con `--sona-fx-intensity` mayor que 0, que ya vale 0 con movimiento reducido, alto contraste y `forced-colors`.
> - **Tokens retirados:** `--sona-fx-glow-radius` y `--sona-fx-trail-length` no se usaban; las medidas están en `drawMagic.ts`.
> - **Partículas:** 120 de humo y 180 chispas como máximo, creadas una sola vez.
> - **Destellos:** el halo tarda 150 ms en encenderse y 800 ms en apagarse. Con muchas teclas a la vez, la luz se reparte.
> - **Hebras y columnas** (petición de la autora): trazos con degradado, sin desenfoques. Como mucho 84 hebras entre todas las teclas pulsadas. Al soltar una tecla, su columna sube sola y se desvanece en 2,4 s, con tres hebras; caben 24 a la vez. Con más de 36 columnas se quita su resplandor. Se deforman despacio: hay un test que limita lo que cambian de una imagen a la siguiente.
> - **Luz sobre el teclado:** tenue y solo en la parte alta de las teclas vecinas. La tecla pulsada se sigue distinguiendo por su color y su marca. Mientras hay luz, el teclado se dibuja en cada imagen.
> - **Rendimiento insuficiente:** el umbral es de 45 imágenes por segundo de media y no de 60, porque a 60 Hz la media ya ronda los 16,7 ms y una pantalla de 50 Hz no es un equipo lento. Un segundo lento deja la mitad de las partículas; dos seguidos pasan a la simple hasta cerrar Sona o volver a elegir la mágica.
> - **Medida** a 2560 px de ancho, repitiendo las teclas cuatro veces por segundo con el pedal pisado: con 11 teclas a la vez, unos 15 ms entre imágenes de mediana (unas 65 por segundo). Con las 88, de 18 a 20 ms, frente a 11–12 ms de la simple: el doble de los 4 ms previstos, así que baja sola a la simple. Se acepta porque nadie toca así.

### Trabajo futuro: espaciado del texto (no entra en el MVP)

> **Implementado en SONA-44 (2026-12-07)**, por decisión de la autora. Ajuste `ui.textSpacing` (`normal` | `wide`) en "Apariencia y accesibilidad" y en la página de muestra. Tokens en `tokens.css`, con valores normal → amplio: `--sona-leading-body` 1,5 → 1,75; `--sona-leading-tight` (títulos) 1,25 → 1,5; `--sona-tracking-body` `normal` → 0,12em; `--sona-word-spacing` `normal` → 0,16em; `--sona-paragraph-spacing` 0 → 2em. Se aplican de forma global en `theme.css`: el espaciado entre letras y palabras se fija en cada elemento, para que el `em` sea el de su propio tamaño; el espacio tras párrafo se pone **entre bloques** (`p + p`, `p + ul/ol/dl`) y no tras cada `<p>`, para no separar la descripción de un campo de su control. La partitura (VexFlow) no lo aplica, igual que la fuente y el tamaño. Lo que sigue es el planteamiento original.

Decisión de la autora: **no en el MVP, pero se abordará más adelante.** Qué implicaría:
- **Ajuste "Espaciado del texto"** en "Apariencia y accesibilidad" (p. ej. `ui.textSpacing`: `normal` \| `wide`), aplicado como `data-text-spacing` igual que los demás (D6).
- **Tokens nuevos**: `--sona-leading-body` (interlineado), `--sona-tracking-body` (espacio entre letras), `--sona-word-spacing` y `--sona-paragraph-spacing`. Los componentes ya deben usar tokens de interlineado (D3) para que el cambio sea solo de valores.
- **Referencia: WCAG 1.4.12 (Espaciado del texto, AA)**. La interfaz **ya tiene que aguantar** sin perder contenido ni funcionalidad que la usuaria aplique: interlineado de 1,5 veces el tamaño de la fuente, espacio tras párrafo de 2 veces, espacio entre letras de 0,12 veces y entre palabras de 0,16 veces. Es lo que habría que ofrecer como nivel "amplio" (y lo que recomiendan las guías de dislexia, que insisten más en el espaciado que en la fuente).
- Se probará igual que el tamaño de texto: página de muestra y lista manual en los dos idiomas.
- Al crear `docs/accesibilidad.md` (D10), este punto se recoge allí como trabajo pendiente, y conviene un ticket en Jira para no perderlo.

---

## Plan de implementación

**Autora, con ayuda de `producto` y `musicologo`** (no bloquea el mecanismo, que se hace con la paleta provisional):
1. Ideas de paleta y estilo: **ya compartidas** (`docs/producto/estilo-visual.md`).
2. `producto` le propone, sobre su paleta y con la tabla de `scripts/palette.mjs` (D11), qué tono va en cada token de interfaz (claro, oscuro y alto contraste), los fondos, los radios, las sombras y los efectos de luz; `musicologo`, los de manos, voces y partitura, y las señales sin color de D4. Los dos le **comprueban contraste y daltonismo** con el test de D9 y la página de muestra. **Ningún agente fija valores sin su aprobación.**

**`front` (SONA-5):**
1. Instalar Tailwind 4, su plugin de Vite, `prettier-plugin-tailwindcss`, `@base-ui/react`, `lucide-react`, `clsx`, `axe-core`, `colorjs.io` (solo para el script) y los plugins de ESLint (D1, D8, D11, D12). Comprobar `npm run format:check` y `npm run lint` con el plugin de Prettier.
2. `styles/tokens.css` (todos los nombres de D3, la paleta de la autora en `--sona-palette-*` y los tokens con significado en grises provisionales hasta su aprobación), `styles/theme.css` (`@theme inline`, sin paleta por defecto), `Sona Accidentals` y las fuentes (D6). `styles.css` se reparte entre ellos; `.music-text` pasa a usar el token (precisa la ADR 0012 D8). `scripts/palette.mjs` (D11) e `Icon` (D12).
3. `theme/colors.ts` (`readThemeColors`, `useThemeColors`), `theme/motion.ts` (`useReducedMotion`) y `theme/appearance.ts` (`applyAppearance`) con sus tests.
4. Componentes de `ui/` (D2) con tests de rol, teclado y `axe`.
5. `contrast.test.ts` y la ayuda de `axe` (D9).
6. Página de muestra (D7), solo en desarrollo.
7. Migrar `LanguageSettings` y `App` a los componentes nuevos.
8. Verificar en la página de muestra los puntos "a verificar" de esta ADR (`appearance: base-select`, `local()` con la CSP, Segoe UI Symbol en negrita, "Tamaño del texto" de Windows) y anotar el resultado aquí.

**`back`:**
1. Dominio IPC `appearance` y `src/shared/ui/appearance.ts` (esquema, valores por defecto, `WINDOW_BACKGROUND`), coordinado con `front`.
2. Lectura al arrancar, `nativeTheme.themeSource`, `backgroundColor` y `setBackgroundColor` al cambiar el tema.
3. Comprobar la barra de título y los diálogos nativos con cada tema y anotarlo aquí.

**Tickets nuevos sugeridos (los crea quien coordine Jira):** "Apariencia y accesibilidad en Ajustes" (Story: la interfaz de los siete ajustes en P7) y "`docs/accesibilidad.md`" (Task, `arquitecto`).

**SONA-23 (armazón)** hereda: reorganización al 200 % de texto, barra lateral plegable a iconos, `scroll-padding` bajo las barras fijas y el acceso a la página de muestra en desarrollo.

---

## Consecuencias

**Positivas**
- La autora define el aspecto entero (su paleta, efectos de luz, radios, movimiento) cambiando valores en un único fichero; ninguna librería impone su estética.
- Accesibilidad comprobada en cada `npm run test` (axe, teclado, contraste en los cuatro juegos de colores) y en cada `npm run lint`, además de la revisión manual con lector de pantalla.
- Stack muy demandado (React + Tailwind + primitivas *headless* al estilo shadcn/ui).
- Los colores llegan igual a HTML, VexFlow y Canvas, y siguen al tema, al contraste y a los temas de Windows.
- CSS estático: deja abierta la retirada de `'unsafe-inline'` de la CSP (falta comprobar si Base UI inyecta `<style>`).

**Negativas / costes**
- Siete ajustes de apariencia multiplican las combinaciones que probar. Se acota con tokens en `rem`, `min-height` en lugar de alturas fijas, la página de muestra y la lista manual.
- Cuatro juegos de colores (claro, oscuro y sus versiones de alto contraste) que la autora tiene que definir.
- VexFlow y la cascada tienen que redibujar al cambiar de tema y dibujar señales sin color (rellenos, letras): es trabajo extra en el *spike* S1 y en la cascada.
- Tailwind añade una forma de escribir CSS que hay que aprender, y su empresa pasó por una crisis en 2026 (hoy, dentro de Shopify).
- Base UI es más joven que Radix; si fallara en accesibilidad, el cambio queda limitado a `src/renderer/src/ui/`.
- Unos 150–250 kB de fuentes en el instalador.

---

## Preguntas para la autora

1. **Paleta y estilo:** *respondida en parte (2026-12-06)*, en [`estilo-visual.md`](../producto/estilo-visual.md). Falta, y te lo propondrán `producto` y `musicologo` con la tabla de D11:
   - qué tono de la paleta va en cada papel (acento, foco, estados, mano derecha e izquierda, voces) en claro, en oscuro y en alto contraste;
   - los colores de error, aviso y éxito: ¿salen de tu paleta (el rosa puede servir para "peligro") o prefieres rojo, ámbar y verde convencionales, que se reconocen mejor? **Recomendación:** convencionales para los estados (lo esperan todas las usuarias) y tu paleta para todo lo demás;
   - si te sirven **2 o 3 apps de referencia** o capturas del tipo de "efecto de luz" que imaginas (resplandor, degradado, brillo en el borde): ayudaría a acertar a la primera.
   Mientras tanto, `front` trabaja con grises provisionales. ¿Te parece bien?
2. **Primitivas: Base UI (recomendada) o React Aria.** Base UI es más popular y está en el ecosistema shadcn/Tailwind; React Aria (Adobe) tiene la accesibilidad más probada, pero es menos usada y más verbosa. **Recomendación: Base UI**, con la verificación automática y manual de D9 como red de seguridad.
3. **¿Storybook?** **Recomendación: no por ahora**; página de muestra dentro de la app, solo en desarrollo. Se reconsidera si un día quieres pruebas visuales automáticas o practicar Storybook por empleabilidad.
4. **Modo oscuro en el MVP:** *respondida (2026-12-06)*. Sí, claro y oscuro desde el MVP; por defecto, el del sistema.
5. **Selector "Sistema / Claro / Oscuro" en Ajustes.** **Recomendación: sí**, dentro del bloque "Apariencia y accesibilidad", con "Sistema" por defecto. El mecanismo ya queda hecho (D5).
6. **Alto contraste propio: ¿en claro y oscuro, o uno solo?** **Recomendación: los dos** (siguen al tema). Uno solo ahorra definir un juego de colores, pero obliga a quien usa oscuro a pasar a claro para tener más contraste.
7. **Tamaño de "los botones" o de "los controles".** **Recomendación:** un único ajuste "Tamaño de los controles" (compacto/normal/grande, por defecto normal) para todos los elementos interactivos, con la barra de transporte de P4 siempre un nivel por encima. ¿Te vale así o lo quieres solo para los botones?
8. **Movimiento reducido en la cascada y el cursor.** **Recomendación:** la cascada sigue moviéndose (es la función) y se puede ocultar; el cursor avanza a saltos por tiempo; la partitura salta por sistema. ¿Estás de acuerdo o prefieres que la cascada se detenga?
9. **Qué fuentes alternativas ofrecer.** La evidencia no respalda que ninguna mejore la lectura con dislexia; lo que cuenta es la preferencia personal. **Recomendación:** Segoe UI (por defecto) + **Atkinson Hyperlegible Next** + **Lexend**, y **OpenDyslexic** solo si la quieres (es la que más gente pide por su nombre, pero tiene dos pesos y no se puede recortar). ¿Cuáles incluimos?
10. **Niveles de texto.** **Recomendación:** 100, 125, 150, 175 y 200 %, y el grosor como interruptor normal/negrita. ¿Te parecen bien?
11. **¿Un ajuste de espaciado del texto?** Las guías de dislexia insisten más en el espaciado que en la fuente. No lo has pedido; **recomendación:** no en el MVP, pero los tokens de interlineado y espaciado ya lo permitirían (y WCAG 1.4.12 obliga a que la interfaz lo aguante igualmente).
12. **`docs/accesibilidad.md`** como guía común para todos los tickets de interfaz. **Recomendación: sí.**
13. **Iconos: Lucide** (trazo fino configurable, la más usada), Phosphor (pesos *thin*/*light*) o Tabler. **Recomendación: Lucide** con trazo de 1,5. Si quieres compararlas, `front` puede poner los mismos diez iconos de cada una en la página de muestra.
14. **Fondo de la cascada con efectos en el tema claro** (nueva, D13). Los resplandores y estelas lucen sobre fondo oscuro y casi desaparecen sobre blanco. **Recomendación:** la zona de la cascada y el teclado mantiene un fondo oscuro también en el tema claro (como un escenario), con sus propios tokens; el resto de la interfaz sigue el tema. ¿Te parece bien? *Respondida el 2026-12-06: sí (U1, U2).*

---

## Respuestas de la autora (2026-12-06)

La autora acepta todas las recomendaciones. La de Storybook la respondió la última, el mismo día, y con ella la ADR pasa a **aceptada**.

1. **Paleta:** ideas en [`estilo-visual.md`](../producto/estilo-visual.md). **Estados con rojo, ámbar y verde convencionales** y su paleta para todo lo demás: de acuerdo. La asignación de tonos a cada token se la proponen `producto` y `musicologo` (D11).
2. **Primitivas:** **Base UI**.
3. **Storybook:** **no**. Solo la página de muestra dentro de la app (D7). Puede añadirse más adelante.
4. **Modo oscuro en el MVP:** sí, según el sistema (respondida antes).
5. **Selector Sistema / Claro / Oscuro en Ajustes:** **sí**.
6. **Alto contraste:** en **claro y oscuro**.
7. **Tamaño de los controles:** para **todos** los controles, tres niveles, por defecto normal y la barra de transporte un nivel por encima.
8. **Movimiento reducido:** la cascada sigue y se puede ocultar, el cursor avanza a saltos y la partitura salta por sistema. Con los modos de la cascada (punto 13), "ocultar" es el modo sin animación, y la cascada mágica pasa a la simple (D13).
9. **Fuentes:** **Segoe UI** (por defecto), **Atkinson Hyperlegible Next** y **Lexend**. OpenDyslexic **no** se incluye.
10. **Niveles de texto:** 100, 125, 150, 175 y 200 %, y el grosor como interruptor normal/negrita.
11. **Espaciado del texto:** no en el MVP, **pero se abordará en el futuro** y debe quedar escrito: ver "Trabajo futuro: espaciado del texto" (tras D13) y [`docs/accesibilidad.md`](../accesibilidad.md).
12. **`docs/accesibilidad.md`:** **sí**.
13. **Iconos:** **Lucide**, trazo de 1,5.
14. **Efectos de luz:** descritos en `estilo-visual.md` ("Efectos de luz"), con tres modos de cascada (sin animación, simple y una con efectos de nombre provisional). Se recogen en D13. El ajuste del modo es de la ADR o el ticket de P4. El nombre del modo con efectos lo decide ella. La pregunta 14 (fondo de la cascada en el tema claro) **no bloquea** esta ADR: se resuelve con la asignación de la paleta (D11) o en el ticket de la cascada. *Resuelta el 2026-12-06 con la asignación de la paleta: ver la sección siguiente.*

---

## Actualización 2026-12-06: asignación de la paleta

La autora ha decidido qué color de su paleta va en cada papel. Esta sección **no cambia las decisiones D1–D13**: las completa con lo que faltaba (D11 y pregunta 14), amplía la lista cerrada de tokens de D3 y precisa el test de D9. Material de partida:
- [`propuesta-colores.md`](../producto/propuesta-colores.md) (`producto`: interfaz) y [`colores-musicales.md`](../musica/colores-musicales.md) (`musicologo`: manos, voces, partitura y cascada), con los datos de [`datos-contraste-paleta.md`](../producto/datos-contraste-paleta.md).
- **Resultado consolidado: "Colores por rol" en [`estilo-visual.md`](../producto/estilo-visual.md)**, que mantiene `producto`. Es la referencia de valores para `tokens.css`.

**Los valores no se copian en esta ADR.** La fuente de verdad en el código es `tokens.css`, validado por el test de D9.

### U1. Asignación decidida (D11, pregunta 14)

- **Interfaz:** todas las recomendaciones de `propuesta-colores.md`. Acento azul de la paleta (p9 en oscuro, p7 en claro), foco p10 en oscuro y p6 en claro, fondos casi negros en tres escalones en oscuro y gris claro con tarjetas blancas en claro, sin acento secundario (no se añade `accent-secondary`), estados con rojo, ámbar y verde convencionales.
- **Manos, voces y cascada:** las recomendaciones de `colores-musicales.md`. MD rosa y MI azul, con señales sin color (U4). La partitura no lleva colores de mano. Voces con la opción V2 (U3), que se implementa en **SONA-45**. Cascada mágica con efectos por registro (E2), con velocidad y pedal (U7).
- **Pregunta 14:** la cascada y el teclado van **siempre sobre un escenario oscuro**, también en el tema claro. El color del escenario es el fondo del tema oscuro (opción A1) y, en alto contraste, el fondo del oscuro de alto contraste (U2).
- **MI en alto contraste (claro y oscuro):** `#4868F5`, p8 aclarado en OKLCH con el mismo tono (valor calculado, D11), aprobado por la autora el 2026-12-06. Da 4,57:1 sobre `#000000` y 4,59:1 sobre la tecla blanca. Ver `colores-musicales.md` §1.4.
- **Valores "a verificar"** de las propuestas (grises, rojos, ámbares, verdes, mezclas): `front` los pasa a `tokens.css` y los valida con `scripts/palette.mjs` y el test de D9. Si uno no cumple, `producto` o `musicologo` proponen el paso siguiente de la escala del mismo color, y la autora lo aprueba. **Ningún agente cambia un valor sin su aprobación.**
- Los grises provisionales de D3 se sustituyen por estos valores.

### U2. Escenario oscuro

El **escenario** es la zona de P4 con la cascada y la franja del teclado. También incluye su leyenda y sus rótulos y cualquier vista futura de notas en piano roll, como la de Ajustar pulso (H-045). Su aspecto **no sigue el tema**.

- **HTML:** el escenario es un componente `Stage` (en `src/renderer/src/ui/`) cuyo contenedor lleva `color-scheme: dark`. Así, el HTML que haya dentro (la leyenda, un control superpuesto si algún día lo hay) resuelve los `light-dark()` del tema oscuro, incluido `focus-ring`. Es la misma técnica que la página de muestra (D7).
- **Tokens de escenario:** `stage-bg`, `stage-text`, `waterfall-grid`, `key-white`, `key-black`, `key-border`, `hand-right`, `hand-left`, `hand-none`, `metronome-beat` (si se dibuja en el escenario) y los `--sona-fx-*` de D13.
  - Se escriben **como un solo hexadecimal**, sin `light-dark()`, porque valen lo mismo en los dos temas. Excepción a D3: el test de D9 tiene la lista de tokens de escenario y acepta en ellos un valor único. Cualquier otro token de color sin `light-dark()` sigue haciendo fallar el test.
  - En `:root[data-contrast="high"]` tienen su propio valor, también único (el escenario pasa al negro del alto contraste).
- **Canvas:** `ThemeColors` (D4) agrupa estos colores en `stage: StageColors`. Las funciones de dibujo de la cascada y del teclado **reciben solo `StageColors`**, así que el tipo impide usar el acento u otros colores de la interfaz (U6).
- **`forced-colors`:** como dice D5, el escenario usa colores del sistema, aunque el tema de contraste de Windows sea claro. Ahí prima la preferencia del sistema sobre el escenario oscuro.
- `WINDOW_BACKGROUND` (D5) no cambia: sigue siendo el `bg` de cada tema.

### U3. Tokens nuevos y cambios en la lista de D3

| Token `--sona-color-*` | Grupo de D3 | Uso | Valor (lo fija `estilo-visual.md`) |
|---|---|---|---|
| `hand-none` | Manos y voces | Notas sin mano asignada (antes del reparto, piano roll de Ajustar pulso, H-045). Sin relleno de mano: ni sólido ni rayado | Gris neutro, sin tono |
| `score-ink-muted` | Partitura | Tinta atenuada: en Editar, la voz que no se está editando (V2, SONA-45) | Gris de la partitura |
| `stage-bg` | Teclado y cascada | Fondo del escenario. **Sustituye a `waterfall-bg`** y a `--sona-fx-backdrop` (D13), que se eliminan: la cascada simple, la mágica y la franja del teclado comparten fondo | Oscuro en los dos temas |
| `stage-text` | Teclado y cascada | Rótulos dibujados en el Canvas del escenario (nombres de nota, rótulos de mano). El `text` del tema claro no se ve sobre fondo oscuro | Claro en los dos temas |

- **Por qué `score-ink-muted` y no `ink-muted`:** D3 pone el prefijo del grupo en los tokens de dibujo (`score-ink`, `score-bg`…). La tinta atenuada solo existe en la partitura.
- **`voice-1` y `voice-2` se mantienen** y los dos apuntan a `score-ink` (V2: la partitura va en tinta). La voz no activa en Editar se pinta con `score-ink-muted`. Una nota compartida por las dos voces (unísono) va siempre en `score-ink`.
- **No se añade un token para la marca de la tecla pulsada:** se pinta con `key-black` sobre la tecla blanca y con `key-white` sobre la negra (U4). Un token aparte solo duplicaría esos dos valores.
- **No se añade `accent-secondary`** (respuesta de la autora a la propuesta de `producto`).

### U4. Señales de mano y tecla pulsada (D4)

- **Cascada:** la MD lleva relleno sólido. La MI lleva contorno de 2 px y relleno rayado a 45° (rayas del color de la mano sobre el mismo color al 35 %). En alto contraste, el contorno pasa a 3 px y las rayas se ensanchan. Las notas sin mano usan `hand-none`, sin relleno de mano.
- **Leyenda fija** en una esquina del escenario: "■ MD" y "▨ MI" ("RH"/"LH" en `en-GB`). Es HTML dentro de `Stage` y sus textos salen del catálogo de i18n.
- **Abreviaturas:** **MD/MI** (RH/LH), como fija [`terminologia.md`](../musica/terminologia.md). No se usan "D"/"I" ni "R"/"L".
- **Rótulos dentro de las notas:** son opcionales y por defecto no se muestran. Si `musicologo` necesita una forma de una sola letra para notas estrechas, la fija en `terminologia.md`, no aquí.
- **Teclado:** la tecla pulsada se rellena con el color de su mano y lleva una **marca inferior** (alrededor del 20 % de la altura de la tecla). La marca es sólida para la MD y rayada para la MI, y va **en tinta**: `key-black` en la tecla blanca y `key-white` en la negra.
  - Entre la marca y el relleno de color queda una **banda de separación** de al menos 1 px CSS del color base de la tecla. Así, lo que hay junto a la marca es siempre el color base de su tecla, y el par que se mide es tinta frente a color base, con independencia del color de la mano.
  - Si dos manos pulsan la misma tecla en momentos que se solapan, la tecla muestra la mano del último ataque.
- **Partitura:** sin colores de mano (mano = pentagrama en el MVP).

### U5. Test de contraste (D9): pares nuevos y precisados

La última fila de la tabla de umbrales de D9 se sustituye por estas:

| Par | Estándar | Alto contraste |
|---|---|---|
| `hand-right`, `hand-left`, `hand-none` sobre `stage-bg` | 3:1 | 4,5:1 (`hand-left` de alto contraste: `#4868F5`, U1) |
| `hand-right`, `hand-left`, `hand-none` sobre `key-white` y sobre `key-black` | 3:1 | **No se mide**: lo sustituye la fila siguiente |
| **Marca de tecla pulsada:** `key-black` sobre `key-white` y `key-white` sobre `key-black` | 3:1 | 4,5:1 |
| `stage-text` sobre `stage-bg` | 4,5:1 | 7:1 |
| `metronome-beat` sobre `stage-bg` (si se dibuja en el escenario) | 3:1 | 4,5:1 |
| `voice-*`, `score-ink`, `score-ink-muted`, `note-active`, `score-cursor` sobre `score-bg` | 3:1 | 4,5:1 |

- **Por qué el teclado en alto contraste se mide por la marca y no por el relleno.** Para dar 4,5:1 a la vez frente a la tecla blanca y frente a la negra, un color necesitaría una luminancia relativa de entre 0,175 y 0,183, y ningún color de la paleta cae en esa franja. Por eso, en alto contraste, lo que dice "pulsada" es la marca en tinta (con la banda de U4). El relleno de color solo refuerza. Lo mismo vale para el estándar si algún día una mano no llega a 3:1 en una tecla: la señal que cuenta sigue siendo la marca.
- **Los colores de mano solo se miden contra el escenario y las teclas.** Nunca se dibujan sobre `bg`, `surface` ni `score-bg` (U6).
- **Daltonismo:**
  - Se mantiene la distancia mínima entre `hand-right` y `hand-left`, en los juegos estándar y de alto contraste. El umbral es el criterio de `colores-musicales.md`: ΔE OKLab de al menos 0,10 en las tres simulaciones.
  - **El par `voice-1`/`voice-2` sale** de esta comprobación: con V2 son el mismo color a propósito, y las voces se distinguen por las plicas y por la tinta atenuada.
- `score-ink-muted` tiene que distinguirse de `score-ink` a simple vista. No hay un umbral normativo para eso: se revisa en la página de muestra (D7) con un compás de dos voces.

### U6. Acento y manos: cada uno en su zona

El acento del tema oscuro (p9) es un azul vecino del de la MI (p8) y es el candidato de `musicologo` para la MI en el alto contraste oscuro. Para que nunca se confundan:

- **Dentro del escenario no se usan los colores de la interfaz:** `accent*`, `selection`, `info*`, `provenance-*` ni `note-active`. Solo se usan los tokens de escenario de U2. Lo garantiza el tipo `StageColors` en el Canvas. En el HTML de `Stage`, la regla se revisa en el código.
  - La única excepción es `focus-ring`, si algún día hay un control enfocable dentro del escenario. Se distingue por la forma (un anillo separado 2 px), no por el color.
  - La nota que llega a la tecla se aclara hacia el blanco a partir del color de su mano (`colores-musicales.md` §3), sin usar `note-active`.
- **Fuera del escenario no se usan los colores de mano.** En la interfaz y en la partitura, las manos se nombran con texto ("mano derecha", "MD") e iconos en el color del texto. El selector de mano de Editar no lleva rosa ni azul.
- **Selección en la partitura:** solo la caja `score-selection` usa el acento; las cabezas seleccionadas se quedan en `score-ink` (decisión de la autora, 2026-12-06), para que la nota activa sea el único estado que colorea cabezas (en claro, p3 y p7 casi coinciden con deuteranopía). No hay choque con las manos, porque la partitura no lleva colores de mano.
- **Efectos de luz:** los halos por registro (U7) usan también p8 y p9, pero son decorativos y nunca sustituyen al color ni al relleno de la barra (D13).
- Si en el futuro se quisiera el acento dentro del escenario (p. ej. un marcador de bucle sobre la cascada), habría que cambiar esta ADR y comprobar su distancia con las dos manos en las tres simulaciones de daltonismo.

### U7. Cascada mágica (D13)

- **Efectos por registro (E2):** `--sona-fx-glow-1` … `--sona-fx-glow-8` apuntan a `--sona-palette-3` … `--sona-palette-10`, del grave al agudo. El índice sale de la altura MIDI (21–108) con la fórmula de `colores-musicales.md` §4.1. El cálculo es una función pura en `src/renderer/` con su test.
- `--sona-fx-spark` es un solo color. La MD puede llevar un filo luminoso de 2 a 4 px con su rosa a baja opacidad: es un detalle pequeño, que D13 permite.
- **Velocidad:** el tamaño y la opacidad del halo son proporcionales a `velocity / 127`, con el tope de `--sona-fx-intensity`. Un acorde de 10 notas en ff a dos manos se añade a las pruebas de destellos de D13.
- **Pedal:** el humo de una nota que el pedal de resonancia mantiene sigue flotando después de soltar la tecla y se desvanece al soltar el pedal, con la caída suave de D13. Ese humo **cuenta en el límite de 300 partículas** y es lo primero que se recorta si el rendimiento no llega (degradación de D13).
- El fondo es `stage-bg` en todos los modos.

### U8. Implementación de SONA-5: precisiones de D5 y D6

- **`WINDOW_BACKGROUND` depende también del contraste** (amplía D5, que preveía `{ light, dark }`): `{ standard: { light, dark }, high: { light, dark } }` en `src/shared/ui/appearance.ts`, con `windowBackground(theme, contrast)`. Un test del proyecto `renderer` comprueba que coincide con `--sona-color-bg` de `tokens.css` en los cuatro juegos.
- **Evento `appearance:settingsChanged`** (D6 no lo preveía): `main` emite los ajustes completos tras cada `setSettings` que cambie algún valor; el renderer vuelve a llamar a `applyAppearance`. Es el primer evento del contrato IPC (ADR 0008).
- **Ajustes con valores no válidos:** al leerlos, cada clave no válida vuelve a su valor por defecto sin afectar a las demás.
- **Colores ajustados con la autora (2026-12-06), tras el test de D9:** `border-control` claro `#85858E` (3:1 sobre `surface-sunken`) y fondos de aviso blancos en el alto contraste claro (7:1). Dio también el visto bueno a los valores calculados y provisionales de `tokens.css` en la página de muestra.
- **Comprobaciones a mano de la autora (2026-12-06, `npm run dev` en Windows 11), todas correctas:**
  - `appearance: base-select`: el selector se ve con los estilos de Sona y funciona con teclado y Narrador (D2).
  - `local()` con la CSP: `Sona Accidentals` carga sin avisos de la CSP (D6).
  - Segoe UI Symbol en negrita: las alteraciones se ven bien en normal y en negrita (D6).
  - "Tamaño del texto" de Windows: la app lo respeta (D6).
  - Barra de título y diálogos nativos: siguen a `themeSource` cuando el tema de la app es el contrario al de Windows (D5).
  - Sin destello al arrancar con el tema guardado (D5).
  - Lista de `docs/accesibilidad.md` §4 sobre la página de muestra: teclado, Narrador, temas de contraste de Windows, tamaños de texto, controles y fuentes.

---

## Fuentes (consultadas el 2026-12-06)

- Versiones, *peer dependencies* y descargas semanales: `npm view` y `api.npmjs.org` (tailwindcss, @tailwindcss/vite, @base-ui/react, radix-ui, @radix-ui/react-dialog, react-aria-components, @mui/material, @mantine/core, @fluentui/react-components, storybook, @storybook/react-vite, axe-core, vitest-axe, eslint-plugin-jsx-a11y, eslint-plugin-jsx-a11y-x, eslint-plugin-better-tailwindcss, prettier-plugin-tailwindcss, @fontsource-variable/atkinson-hyperlegible-next, @fontsource-variable/lexend, @fontsource/opendyslexic).
- shadcn/ui, Base UI por defecto (julio de 2026; Radix sigue soportado): https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- Tailwind Labs se une a Shopify: https://tailwindcss.com/blog/tailwind-is-joining-shopify y https://betakit.com/tailwind-finds-stable-long-term-home-with-shopify-acquisition/
- Despidos en Tailwind Labs (enero de 2026): https://www.devclass.com/ai-ml/2026/01/08/tailwind-labs-lays-off-75-percent-of-its-engineers-thanks-to-brutal-impact-of-ai/4079571
- Electron, `nativeTheme` (`themeSource`, `shouldUseHighContrastColors`, `inForcedColorsMode`): https://www.electronjs.org/docs/latest/api/native-theme
- Electron, modo oscuro: https://www.electronjs.org/docs/latest/tutorial/dark-mode
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Directiva (UE) 2019/882 (artículos 2, 3 y 4): https://eur-lex.europa.eu/eli/dir/2019/882/oj/eng
- Ley 11/2023, de 8 de mayo (BOE-A-2023-11022): https://www.boe.es/buscar/act.php?id=BOE-A-2023-11022
- EN 301 549 v4.1.1 publicada y fecha prevista de su cita en el DOUE (NDA, Irlanda): https://nda.ie/news/en301549-published
- Comisión Europea, normas armonizadas de accesibilidad (v3.2.1): https://digital-strategy.ec.europa.eu/en/policies/web-accessibility-directive-standards-and-harmonisation
- Wery y Diliberto (2017), OpenDyslexic, *Annals of Dyslexia* 67: https://pmc.ncbi.nlm.nih.gov/articles/PMC5629233
- Azzarello et al. (2026), metaanálisis sobre fuentes y dislexia, *Annals of Dyslexia*: https://strathprints.strath.ac.uk/97732/
- Dyslexia Scotland, formatos tipográficos (no hay una fuente "para dislexia" universal): https://dyslexiascotland.org.uk/dyslexia-friendly-typed-formats
- British Dyslexia Association, *Dyslexia Style Guide* 2023 (citada a través de las guías anteriores; no se ha podido leer el original).
- Atkinson Hyperlegible Next (Braille Institute, OFL): https://github.com/googlefonts/atkinson-hyperlegible-next
- Lucide (`strokeWidth`, `absoluteStrokeWidth`, licencia ISC): https://lucide.dev/guide/packages/lucide-react
- Tailwind CSS 4, `@theme`, `@theme inline` y `@custom-variant`: https://tailwindcss.com/docs/theme
- Base UI: https://base-ui.com/react/overview/quick-start
