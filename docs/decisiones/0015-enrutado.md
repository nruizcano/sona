# 0015 — Enrutado: React Router 8 con router por *hash*
Estado: aceptada
Fecha: 2026-12-07 (propuesta y aceptación), 2026-12-08 (actualización: precisión en D4 con las convenciones de Zustand, SONA-49), 2026-12-23 (precisión en D3, D5 y D6: la ficha junto a la lista, SONA-54; y en D3: la app se abre en Inicio, SONA-55)

> Documento del agente `arquitecto`. Ticket SONA-23 (navegación y armazón). Fija la librería de enrutado, el mapa de rutas del MVP, cómo convive con Zustand, la accesibilidad al cambiar de pantalla y cómo se prueba.
> **Decisión tomada por la autora el 2026-12-07.** Esta ADR la deja por escrito con los detalles que necesitan `front` y `back`.
> Versiones consultadas el 2026-12-07 con `npm view` y `api.npmjs.org` (semana del 2026-11-30 al 2026-12-06). La API se ha comprobado en los tipos, el código y la documentación oficial que publica el propio paquete `react-router@8.5.3` (`node_modules/react-router/docs` y `CHANGELOG.md`), no de memoria.

---

## Contexto

- Hasta ahora `Root.tsx` elige la pantalla con un `useHash()` propio (`src/renderer/src/dev/route.ts`) y solo distingue la app de la página de muestra (`#ui-catalog`).
- SONA-23 crea el armazón: barra lateral (P0) y las pantallas P1, P2, P3 y P7 del MVP; P4 llega en M2. Hacen falta rutas con parámetros (id de canción, id de arreglo, sección de Ajustes).
- La ADR 0010 impone: **sin *fallback* de SPA**. Una ruta desconocida da 404 en `app://sona/`, así que el front usa enrutado por *hash* o en memoria.
- La ADR 0014 deja a SONA-23 la barra lateral plegable a iconos al 200 % de texto, el `scroll-padding` bajo barras fijas y el acceso a la página de muestra solo en desarrollo.
- Criterio de la autora (`CLAUDE.md`): preferir lo más demandado en el mercado laboral si encaja bien.

## Opciones consideradas

| | **A. React Router 8** | B. TanStack Router 1 | C. Enrutador por *hash* propio |
|---|---|---|---|
| Versión y licencia | `react-router` 8.5.3, MIT | `@tanstack/react-router` 1.171.0, MIT | — (ampliar `dev/route.ts`) |
| Descargas (semana) | ~86 M | ~33,5 M | — |
| Router por *hash* | `createHashRouter` (modo datos) | Sí (`createHashHistory`) | Sí, a mano |
| Parámetros y rutas anidadas | Sí | Sí, **tipados de punta a punta** | A mano (*parser*, coincidencias, anidado) |
| `aria-current="page"` | `NavLink` lo pone solo | `Link` con `activeProps` | A mano |
| Tests | `createMemoryRouter` con las mismas rutas | `createMemoryHistory` | Fácil, pero todo propio |
| Mercado laboral | **El estándar de React** | Creciendo, menos pedido | No cuenta |
| Dependencias | 2 pequeñas (`cookie-es`, `@remix-run/route-pattern`) | Varias | Ninguna |

- **B** tiene el mejor tipado (rutas y parámetros comprobados por TypeScript). Se descarta por ser menos demandado; el coste es pequeño con unas diez rutas y una ayuda tipada para construir enlaces (D3).
- **C** no añade dependencias, pero obliga a escribir y mantener coincidencias de rutas, anidado, enlaces activos y redirecciones. Y no practica una librería de mercado.

**Elegida: A.**

## Decisión

### D1. Librería, versión y modo

- `react-router@^8.5.3` en **`devDependencies`** (lo instala `front`). Solo lo usa el renderer, que Vite empaqueta entero; no hace falta copiarlo al `asar`. Es el mismo criterio que `react`, `react-i18next` y `tonal` (commit de SONA-9 "Pasar tonal y react-i18next a devDependencies"). Requisitos: `react`/`react-dom` ≥ 19.2.7 (hay 19.3.1) y Node ≥ 22.22 (hay 24 LTS). El paquete es **solo ESM** desde la v8; Vite y Vitest lo cargan sin configuración.
- **No existe `react-router-dom`** en la v8. Imports:
  - `RouterProvider` desde **`react-router/dom`** (usa `flushSync` de `react-dom`).
  - Todo lo demás desde **`react-router`**: `createHashRouter`, `createMemoryRouter`, `NavLink`, `Link`, `Navigate`, `Outlet`, `useParams`, `useNavigate`, `useLocation`, `isRouteErrorResponse`, `useRouteError`, `type RouteObject`.
- **Modo datos** (*data mode*): `createHashRouter(routes)` creado **una vez, fuera del árbol de React** (lo exige la documentación) y pasado a `<RouterProvider router={router} />`. No se usa el modo *framework* (necesita su propio plugin de Vite y servidor) ni `<HashRouter>` declarativo (no permite `lazy` por ruta ni `ErrorBoundary` de ruta).
- **Sin `loader` ni `action`** por ahora: los datos siguen llegando por IPC a Zustand (D4). Se reconsidera en otra ADR si hace falta.

### D2. Por qué *hash* y no `history` ni memoria

- **`createBrowserRouter` (`history`)**: las rutas serían `app://sona/library/…`. Al recargar, el *handler* de `app://` recibiría una ruta que no existe y daría 404 (ADR 0010, sin *fallback*). Descartado.
- **`createMemoryRouter`** en la app: la URL no cambia; al recargar (Ctrl+R en desarrollo, recarga de Vite o `webContents.reload()`) se vuelve siempre a la pantalla de inicio. Se usa **solo en tests** (D7).
- **`createHashRouter`**: la ruta va tras `#` (`app://sona/index.html#/library`). El *handler* solo ve `index.html`, y al recargar se conserva la pantalla y el id. `main` también puede abrir una pantalla concreta con `loadURL(…#/settings/piano)` si algún día lo necesita.
- Consecuencia: **no se usan anclas internas** (`href="#algo"`), porque el *hash* es la ruta. Para ir a una parte de la página se usa `element.focus()` o `scrollIntoView()`. El enlace "Saltar al contenido" es un botón que enfoca `<main>`, no un `href="#main"`.

### D3. Mapa de rutas del MVP

Ficheros de `front` en `src/renderer/src/router/`:
- `routes.tsx`: `export const routes: RouteObject[]` (sin efectos; lo importan los tests).
- `router.ts`: `export const router = createHashRouter(routes)` (lo importa solo `main.tsx`).
- `paths.ts`: ayudas tipadas para construir rutas, para no escribir cadenas sueltas: `paths.library()`, `paths.newSong()`, `paths.song(songId)`, `paths.arrangement(arrangementId)`, `paths.settings(section)`. Usan `generatePath` de `react-router`.

| Ruta (tras `#`) | Pantalla | Notas |
|---|---|---|
| `/` | — | Índice: `<Navigate to="/library" replace />`. Es lo que se ve al arrancar (sin *hash*). |
| `/library` | P1 Mi librería | Inicio. |
| `/new` | P2 Nueva / Importar | Fuera de `/library` para que no se marquen dos entradas de la barra a la vez. |
| `/library/songs/:songId` | P3 Ficha de canción | Bajo `/library`: la barra marca "Mi librería". |
| `/library/arrangements/:arrangementId` | P4 Espacio de trabajo (**M2**) | `lazy` (VexFlow y Tone.js pesan). Se añade en M2. |
| `/settings` | — | Índice: `<Navigate to="piano" replace />`. |
| `/settings/:section` | P7 Ajustes | Secciones: `piano`, `ai`, `appearance`, `language`, `about`; en M2 `metronome` y `export`; en F2 `audio`. Una sección desconocida redirige a `/settings/piano`. La lista vive en `SETTINGS_SECTIONS` (`as const`) y da el tipo `SettingsSection`. |
| `/ui-catalog` | Página de muestra (ADR 0014 D7) | **Solo en desarrollo** (abajo). |
| `*` | "No encontrado" | Texto y enlace a Mi librería. |

> **Precisión (2026-12-23, SONA-55, decisión de la autora):** `/` ya no redirige a `/library`: es la pantalla Inicio (`HomeScreen`, `paths.home()`), la primera entrada de la barra y lo que se ve al arrancar. Mi librería sigue en `/library`. Inicio abre `/new` con estado de navegación (`NewSongLocationState`): una búsqueda, que se lanza al entrar, o la pestaña Composición. Como todo estado del historial, se valida al leerlo.

- **Una sola ruta raíz** con `Component: AppShell` (barra lateral + `<main>` con `<Outlet />`) y `ErrorBoundary: RouteError` (fallos de render y rutas no encontradas, con `isRouteErrorResponse`). Todas las pantallas son hijas.
- **Ids**: son UUID (ADR 0002). Si no existe la canción o el arreglo (borrado, enlace viejo), la pantalla muestra "No se ha encontrado" con enlace a Mi librería; no redirige en silencio.
- **Estado del piano** (abajo en la barra): un `Link` a `paths.settings('piano')`, es decir `#/settings/piano`.
- **Ajustes**: cada sección es una subpágina con su lista de secciones (`NavLink`, `aria-current="page"`). Funciona mejor estrecha al 200 % que una página larga. El orden y los nombres de las secciones los cierra `producto`.
- **Página de muestra solo en DEV**: `routes.tsx` añade la ruta con `...(import.meta.env.DEV ? [{ path: 'ui-catalog', lazy: async () => ({ Component: (await import('../dev/UiCatalog')).UiCatalog }) }] : [])`. Con `DEV` en `false`, Vite elimina la rama y la página no entra en la app empaquetada (como hoy en `Root.tsx`). La barra lateral muestra su entrada solo si `import.meta.env.DEV`. El enlace antiguo `#ui-catalog` sigue funcionando: la historia por *hash* de React Router añade la `/` que falta (`createHashHistory`, comprobado en el código de la 8.5.3).
- **Se retiran** `src/renderer/src/dev/route.ts` (`useHash`, `UI_CATALOG_HASH`) y la elección de pantalla de `Root.tsx`.
- **Descubrir (P8, F4)** no tiene ruta ni entrada hasta la F4.

### D4. Estado: Zustand sigue mandando (ADR 0001 D2)

- **El router solo guarda qué pantalla se ve y sus ids** (`songId`, `arrangementId`, `section`). Es la única fuente de esa información: **no se copia** la pantalla actual a Zustand.
- Los datos (canciones, arreglo abierto, borradores, deshacer, estado del MIDI, preferencias) siguen en Zustand. La pantalla lee el id con `useParams()` y pide al *store* que cargue esos datos.
- **Se navega desde componentes** con `useNavigate()`, `Link` o `NavLink`. Si una acción del *store* termina en otra pantalla (p. ej. crear una canción), devuelve el id y es el componente quien navega a `paths.song(id)`. El *store* no importa el `router`.
- **Barra lateral plegada** (P4, y forzada al 200 % de texto): es estado de interfaz, no va en la URL.

> **Precisión (2026-12-08, SONA-49): convenciones de Zustand.** No cambia la decisión; fija cómo se escriben los *stores*.
>
> - **Versión**: `zustand@^5.1.0`, instalado en SONA-49. Solo lo usa el renderer: va en `devDependencies`, con el mismo criterio que `react-router` (D1).
> - **Dónde**: `src/renderer/src/stores/<nombre>Store.ts`, **uno por área**: `songsStore` y `libraryFiltersStore`; en M2, `documentStore` y `editorUiStore` (ADR 0003). *Slices* solo si un *store* crece mucho.
> - **Forma**: una factoría `createXStore(deps)` con `createStore` de `zustand/vanilla`, una instancia por defecto (`xStore = createXStore(...)`) y un *hook* `useX(selector)` que llama a `useStore(xStore, selector)`.
> - **Selectores siempre**: nunca `useX()` sin selector. Si el selector devuelve un objeto o un *array* nuevo (derivado o con varios campos), se envuelve en `useShallow`.
> - **Middleware**: sin `persist` (lo que se guarda va por IPC a SQLite, ADR 0002); sin `immer` (el `documentStore` usa `produceWithPatches` con su propio historial, ADR 0002); sin `devtools` por ahora. `subscribeWithSelector` se permite si hace falta suscribirse a una parte del estado fuera de React.
> - **Tests** (ADR 0011): cada test crea su *store* con la factoría. Las instancias por defecto (las que usan las pantallas) se restauran tras cada test en un solo sitio, `src/renderer/src/test/setup.ts`, con `xStore.setState(xStore.getInitialState(), true)`; cada *store* nuevo con instancia por defecto se añade ahí. Las acciones se prueban sin React, con un `window.sona` falso.
> - **IPC**: `main` es la fuente de verdad. El *store* guarda **la respuesta de `main`**, no lo que envió; no hay actualizaciones optimistas salvo que una ADR lo diga. Los eventos que emite `main` actualizan el *store*. El *store* no importa el `router` (arriba).
> - **Fuera de Zustand**, y por qué:
>   - **Apariencia** (tema, contraste, tamaño): es un aplicador sobre el DOM que escucha `matchMedia`; no lo lee React.
>   - **Conexión MIDI**: es un adaptador de hardware, y el estado caliente del MIDI no pasa por React (ADR 0001 D2). En M2 podrán ir a un *store* el estado de la conexión y la lista de entradas, **nunca las notas**.
>   - **_Hooks_ locales de una sola pantalla**: se quedan como *hooks* y pasan a un *store* cuando otra pantalla los necesite.
>   - **Utilidades que leen el DOM o *media queries***: no son estado de la app.

### D5. Accesibilidad al cambiar de pantalla

Cruza con `docs/accesibilidad.md` (1.3.1, 2.4.2, 2.4.3, 2.4.6, 4.1.3).

- **Foco al `<h1>`**: cada pantalla pinta su `<h1 tabIndex={-1}>` **de inmediato**, también mientras carga datos. `AppShell` detecta el cambio de ruta (`useLocation().pathname`) y, **salvo en la primera carga**, enfoca el `<h1>` de `<main>` con `focus({ preventScroll: true })` y lleva el *scroll* de `<main>` arriba. Si no hay `<h1>` (fallo), enfoca `<main tabIndex={-1}>`. Al enfocar el título, el lector de pantalla lo lee: no hace falta una región `aria-live` aparte. Chromium decide si el `<h1>` enfocado por código muestra `:focus-visible` según cómo se llegó (con teclado sí, con ratón no); las dos cosas son correctas. **Verificar** en la app.
- **Cambios solo de parámetro** (pasar de una sección de Ajustes a otra) también mueven el foco al `<h1>` de la sección.
- **`document.title` por pantalla**: hook `usePageTitle(text)` en `src/renderer/src/router/`, que pone `"{text} · Sona"` (`APP_NAME`). Lo llama cada pantalla con su texto traducido; P3 y P4 usan el nombre de la canción o del arreglo cuando ya lo tienen. Así sirve para títulos dinámicos sin un segundo mecanismo. Electron copia `document.title` a la barra de título de Windows (`main` no intercepta `page-title-updated`). Esto **modifica la ADR 0012** (tabla de textos de `main`, "Título de la ventana"), que decía "Sona" fijo: decisión de la autora, 2026-12-07.
- **Sección activa**: la barra lateral usa `NavLink`, que pone `aria-current="page"` solo. Además del color, la entrada activa lleva un indicador visible sin color (borde o marca), por `forced-colors` (ADR 0014).
- **Regiones**: `<nav aria-label="…">` para la barra y un único `<main>`. Plegada a iconos, cada entrada conserva su nombre accesible (`aria-label` del texto) y el *tooltip* (ADR 0014 D2).
- **`scroll-padding`**: si hay barras fijas dentro de `<main>`, `scroll-padding-top` en el contenedor que hace *scroll* (WCAG 2.4.11).
- **`ScrollRestoration` no se usa**: el que hace *scroll* es `<main>`, no la ventana, y la vuelta arriba la hace `AppShell`.

> **Precisión (2026-12-23, SONA-54): la ficha se ve junto a la lista.** Las URL no cambian.
>
> - **Rutas (D3):** `/library/songs/:songId` es **hija** de `/library`. `LibraryLayout` mantiene montada la lista y pinta la ficha a su lado, así que abrir, cambiar o cerrar una ficha conserva los filtros y la posición.
> - **Scroll:** en la librería, cada mitad tiene el suyo; `<main>` no se desplaza. En las demás pantallas sigue siendo `<main>`.
> - **Una pantalla principal:** con la ficha abierta, el `<h1>` y `document.title` son los de la ficha. El título de la lista pasa a nivel 2 (`secondary` en `Page`). Cada mitad es una región con nombre.
> - **Foco:** al abrir o cambiar de ficha va a su `<h1>`. Al cerrarla va a su canción en la lista: `AppShell` da preferencia al elemento con `data-route-focus`. Si esa canción ya no está (se ha borrado o la ocultan los filtros), va al `<h1>`.
> - **Si no caben las dos** (menos de 64 rem de ventana, `SPLIT_LAYOUT_MIN_REM`), la ficha ocupa todo el ancho y "Cerrar ficha" vuelve a la lista.

### D6. Fallos y avisos al salir

- `ErrorBoundary` en la ruta raíz: mensaje traducido y enlace a Mi librería. No muestra la pila al usuario (va a `console.error`).
- Si P4 necesita avisar de cambios sin guardar al salir (M2), se usa `useBlocker` de `react-router` con un `AlertDialog` (ADR 0014). Lo decide la ADR o el ticket de P4.

> **Precisión (2026-12-23, SONA-54):** la ficha ya avisa así. `UnsavedEditsGuard` usa `useBlocker` y un `AlertDialog` cuando hay una edición empezada en algún `InlineEditForm`. No pregunta al borrar la canción, que ya se ha confirmado. No cubre cerrar la ventana de la app.

### D7. Tests (ADR 0011)

- Ayuda `renderWithRouter(initialPath, options?)` en `src/renderer/src/test/router.tsx`:
  - crea `createMemoryRouter(routes, { initialEntries: [initialPath] })` con **las mismas `routes`** de la app (o unas propias si se pasan en `options.routes`);
  - renderiza `<RouterProvider router={router} />` (de `react-router/dom`) dentro de los proveedores habituales (i18n de los tests);
  - devuelve `{ router, user }` (`userEvent.setup()`) y lo que devuelve `render`.
- Se comprueba la ruta con `router.state.location.pathname` y la pantalla por su `<h1>` (`findByRole('heading', { level: 1 })`).
- Tests mínimos de SONA-23:
  - `/` lleva a `/library`; `/settings` a `/settings/piano`; una sección desconocida a `/settings/piano`; una ruta desconocida muestra "No encontrado".
  - Clic en una entrada de la barra: cambia la ruta, esa entrada tiene `aria-current="page"` y las demás no, el foco está en el `<h1>` nuevo y `document.title` cambia.
  - El estado del piano lleva a `/settings/piano`.
  - En la primera carga el foco **no** se mueve.
  - La entrada de la página de muestra solo aparece si `import.meta.env.DEV` (con `vi.stubEnv`).
  - `expectNoAxeViolations` en el armazón con la barra normal y plegada (ADR 0014 D9).
- Las pantallas que no prueban navegación se pueden renderizar sueltas, sin router, si no usan `Link` ni *hooks* del router. Si los usan, van con `renderWithRouter`.
- `router.ts` (`createHashRouter`) no se importa en los tests: toca `window.location`.

## Consecuencias

- Una dependencia más en el renderer (React Router 8, ~86 M descargas por semana, MIT), conocida en el mercado.
- Las rutas son cadenas: los errores de escritura no los ve TypeScript. Se mitiga con `paths.ts` y los tests de D7. Es el precio de no elegir TanStack Router.
- Ningún cambio en `main` ni en el contrato IPC: el *handler* de `app://` (ADR 0010) sigue sirviendo solo `index.html` y sus recursos.
- Las URL internas llevan `#/…`; no hay anclas internas en la app.
- `front` retira `dev/route.ts` y la lógica de `Root.tsx` al implementar SONA-23.

## Fuentes (consultadas el 2026-12-07)

- `npm view react-router@8.5.3` (versión, licencia, `peerDependencies`, `engines`, `exports`) y `api.npmjs.org` (descargas).
- Paquete `react-router@8.5.3`: `CHANGELOG.md` (v8.0.0: sin `react-router-dom`, `RouterProvider` desde `react-router/dom`, solo ESM, React ≥ 19.2.7, Node ≥ 22.22), `docs/start/data/installation.md`, `docs/start/data/route-object.md` (`lazy`, `ErrorBoundary`, `handle`), `docs/how-to/accessibility.md` (`NavLink` y gestión del foco), tipos `dist/production/lib/dom/lib.d.ts` (`createHashRouter`, `NavLink` con `aria-current="page"`) y `lib/components.d.ts` (`createMemoryRouter` con `initialEntries`), y `lib/router/history.js` (`createHashHistory`).
- `npm view @tanstack/react-router` (1.171.0, MIT).
