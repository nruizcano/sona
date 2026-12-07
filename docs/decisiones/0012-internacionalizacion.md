# 0012 — Internacionalización: español (`es`) e inglés británico (`en-GB`)
Estado: aceptada
Fecha: 2026-12-05 (propuesta y aceptación)

> Documento del agente `arquitecto`. Ticket SONA-9. Fija **cómo** se traduce Sona: librería, catálogos, elección de idioma, textos de `main` y del instalador, formatos con `Intl`, módulo de formateo musical, idioma de la IA, migración y tests.
> El **contenido** musical (nombres de notas, octavas, figuras, cifrado, términos de piano y estilo del LLM) lo define el `musicologo` en [`docs/musica/terminologia.md`](../musica/terminologia.md). Las 7 decisiones de su sección 9 ya las ha aceptado la autora (2026-12-05) y aquí se dan por cerradas.
> Versiones y descargas consultadas el 2026-12-05 con `npm view` y `api.npmjs.org` (semana del 2026-11-28 al 2026-12-04). **Probado de verdad** en carpetas temporales de `%TEMP%`, fuera del repo, con Electron 45.6.1 (sin ventanas visibles: `show: false` + `offscreen`), Node 24.23 y las mismas versiones del proyecto (React 19.3.1, TypeScript 6.0.3, Vite 8.4.1, Vitest 5.1.2, jsdom 31.0.1, Testing Library 16.3.3).

---

## Contexto

- Requisito nuevo de la autora: la app tiene que estar en **español** y en **inglés del Reino Unido**, con ortografía y terminología británicas (no americanas).
- Hoy todos los textos están escritos en español dentro del código: `App.tsx` ("Versión", "disponible"), `errorMessages.ts` (ADR 0008 D7, con `Intl.NumberFormat('es-ES')` fijo) e `index.html` (`lang="es"`). Los tests comparan con esos textos.
- `main` aún no muestra textos propios: el menú es `null` empaquetada, no hay diálogos ni notificaciones. Llegarán con importar/exportar (ADR 0005, diálogos de abrir y guardar).
- La ADR 0008 ya separa bien las responsabilidades: `main` envía **códigos** de error y `front` decide el texto. Esta ADR mantiene ese principio: **los textos de la interfaz viven en el renderer**.
- Datos que hay que tener en cuenta: el modelo musical es neutro (`step` en letras, figuras como `base`/`dots`, acordes en cifrado americano ASCII, ADR 0002 y `terminologia.md` §0); los textos generados por la IA se guardan (ADR 0006 D6); se exporta MusicXML y MIDI con algún texto generado (ADR 0005: parte "Piano", pistas "Mano derecha"/"Mano izquierda").

**Explicación para la autora (i18n):** "internacionalizar" (*i18n*) es preparar el código para que los textos no estén escritos dentro de los componentes, sino en **catálogos** por idioma, y para que números, fechas y monedas se formateen según el idioma. "Localizar" (*l10n*) es escribir cada catálogo. Lo segundo lo hacen `front`/`back` con la guía de estilo de D11 y la terminología del `musicologo`.

---

## Pruebas realizadas (2026-12-05)

### 1. Idioma del sistema en Electron 45.6.1 (este PC)

Windows de la autora: idiomas preferidos `es-ES, en-GB, de-DE`; región España.

| API | Resultado | Antes de `ready` |
|---|---|---|
| `app.getPreferredSystemLanguages()` | `["es-ES", "en-GB", "de-DE"]` | **Funciona** |
| `app.getSystemLocale()` | `"es-ES"` | **Lanza** |
| `app.getLocale()` | `"es"` (sin región) | Devuelve `""` |
| `app.getLocaleCountryCode()` | `"ES"` | — |
| `app.getPath('userData')` | Funciona | **Funciona** |

Con el *switch* `--lang` (añadido con `app.commandLine.appendSwitch('lang', …)` antes de `ready`):

| `--lang` | `app.getLocale()` | `navigator.language` / `navigator.languages` del renderer | `getPreferredSystemLanguages()` |
|---|---|---|---|
| (ninguno) | `es` | `es` / `["es","es-ES","en-GB","de-DE"]` | sin cambios |
| `en-GB` | `en-GB` | `en-GB` / `["en-GB","es-ES","de-DE"]` | **sin cambios** |
| `de` | `de` | `de` | sin cambios |

- `--lang` cambia el idioma de **Chromium** (y `navigator.language`), pero **no** el de las APIs del sistema. Por eso la detección se hace con `getPreferredSystemLanguages()`: no le afecta lo que la propia app fije con `--lang`.
- Las etiquetas por defecto de los roles de menú (`editMenu`, `fileMenu`, `about`) salen **en inglés americano** ("Edit", "Select All", "Exit") con cualquier `--lang`: Electron no las traduce.
- Con una copia de Electron que **solo** lleva `es.pak`, `en-GB.pak` y `en-US.pak` en `locales/`, la app arranca y funciona con `--lang es` y `--lang en-GB`; con `--lang de` cae a `es` sin error. La carpeta `locales/` pasa de **49 MB a 1,9 MB** sin comprimir.

### 2. `Intl` en Electron 45 (renderer y `main`, mismos resultados)

| Caso | `es-ES` | `en-GB` |
|---|---|---|
| Euros, `style: 'currency'` | `0,15 €` · `1234,50 €` | `€0.15` · `€1,234.50` |
| Dólares, `currencyDisplay: 'code'` | `0,15 USD` | `USD 0.15` |
| Dólares, `symbol` (por defecto) | `0,15 US$` | `US$0.15` |
| Número de 4 cifras | `1234` (sin separador: norma de la RAE) | `1,234` |
| Fecha `dateStyle: 'medium'` | `4 dic 2026` | `4 Dec 2026` |
| Fecha por defecto | `4/12/2026` | `04/12/2026` |
| Plurales (`Intl.PluralRules`) 0, 1, 2, 1 000 000 | `other, one, other, many` | `other, one, other` |
| `RelativeTimeFormat(-1, 'day')` | `ayer` | `yesterday` |
| `ListFormat` | `MusicBrainz, LRCLIB y Wikipedia` | `MusicBrainz, LRCLIB and Wikipedia` (sin coma de Oxford) |
| Unidades | `1,5 MB` · `2 segundos` | `1.5 MB` |
| `Intl.DurationFormat` | existe | existe (`3 minutes, 5 seconds`) |
| `Intl.DisplayNames` | `inglés británico` | `Spanish` |
| `Intl.Collator('es')` | ordena `abeto, Álbum, nube, ñu, zorro` | — |

Hallazgo importante: **el español tiene la categoría de plural `many`** (para millones: "1 000 000 **de** compases"). Cualquier mensaje con plural en `es` necesita las formas `one`, `many` y `other`.

### 3. Glifos de alteraciones (petición del `musicologo`)

| Fuente (Windows 11 de la autora) | ♯ | ♭ | ♮ | 𝄪 U+1D12A | 𝄫 U+1D12B |
|---|---|---|---|---|---|
| Segoe UI / Segoe UI Variable / Arial | Sí | **No** | **No** | **No** | **No** |
| **Segoe UI Symbol** | Sí | Sí | Sí | Sí | Sí |

Dibujados en un *canvas* de Chromium con `font-family: "Segoe UI"`, los cinco glifos salen bien (no hay "tofu"): Chromium recurre solo a Segoe UI Symbol. El ♯, en cambio, sale de Segoe UI y los otros cuatro de Segoe UI Symbol, así que pueden verse con un diseño algo distinto.

### 4. Librería elegida (i18next 27 + react-i18next 18) con el stack del proyecto

Proyecto de prueba con React 19.3.1, TypeScript 6.0.3 (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`), Vite 8.4.1, Vitest 5.1.2, jsdom 31.0.1 y Testing Library:

| Prueba | Resultado |
|---|---|
| `tsc --noEmit` con catálogos en TypeScript (`as const`) y `CustomTypeOptions.resources` | Pasa |
| Clave inexistente (`t('noExiste')`) | **Error de tipos** |
| Falta un placeholder (`t('errors:budgetExceeded')` sin `limit`) | **Error de tipos** (`strictInterpolationChecks`, activo por defecto en i18next 27) |
| Placeholder con otro nombre (`{ limite }`) | **Error de tipos** |
| Plural sin `count` | **Error de tipos** |
| Catálogo `en-GB` al que le falta una clave de `es` (`satisfies CatalogShape`) | **Error de tipos** |
| Componente con Testing Library en `es` y en `en-GB` (`describe.each`) | Pasa: `2 compases` / `2 bars`, `1 compás` / `1 bar`, `(5,00 €)` / `(€5.00)` |
| Plural `many` en `es` con `{{count, number}}` | `1.000.000 de compases` / `1,000,000 bars` |
| `{{count}}` sin `, number` | `1000000 de compases` (sin separadores): hay que usar siempre `, number` |
| `i18n.changeLanguage('en-GB')` con un clic | La pantalla cambia sin recargar |
| Test de paridad en Vitest (mismas claves, mismos placeholders, formas de plural según `Intl.PluralRules`) | Pasa, y falla si se quita `bars_many` de `es` |
| `vite build` | Pasa (276,8 kB, 87,1 kB con gzip, React incluido) |
| `i18next-cli lint` 1.97.0 | Detecta textos escritos a mano en JSX y en atributos (`title="Abrir partitura"`) y **sale con código 1** |

Herramientas de ortografía británica: `cspell` 10.7.0 con `@cspell/dict-en-gb-mit` detecta `color`, `behavior` y `pedaling`, pero **acepta** `quantize`, `harmonize`, `analyze` y `canceled` (el diccionario admite la ortografía -ize de Oxford). No basta para imponer -ise (ver D11).

### 5. Instalador NSIS (electron-builder 26.18.0, NSIS 3.0.4.1)

- `installerLanguages: [en_GB, …]` **no compila**. electron-builder convierte `en_GB` en `MUI_LANGUAGE "English"` (que es la tabla 1033, inglés de EE. UU.) pero escribe sus textos propios con el LCID **2057** (inglés británico). Reproducido con `makensis -WX`: `warning 6040: LangString "MUI_TEXT_INSTALLING_TITLE" is not set in language table of language 2057` → error (electron-builder trata los avisos como errores por defecto). Con 1033 compila.
- NSIS no tiene tabla de idioma británica. Sus textos en inglés solo tienen ortografía americana en la página de licencia ("License Agreement"), que Sona no usa.
- `es_ES` se convierte en `SpanishInternational` (LCID 3082) y los textos propios de electron-builder tienen traducción al español.
- **No se pudo generar el instalador completo** en esta máquina: electron-builder falla al copiar `elevate.exe` a una carpeta temporal (`UNKNOWN: unknown error, copyfile`), tanto desde Git Bash como desde PowerShell, aunque la copia manual funciona. Parece un bloqueo del entorno (antivirus o *sandbox*), no de la configuración. Ver "Lo que no se ha podido probar".

### Lo que no se ha podido probar

1. El **instalador NSIS** con `installerLanguages: [en_US, es_ES]` de principio a fin, y qué idioma elige al ejecutarse (no se quiso abrir el instalador en la pantalla de la autora). `back` lo comprueba con `npm run build:win` (D6).
2. Los **diálogos nativos** de abrir y guardar: no se abrieron para no mostrar ventanas. Según la documentación, sus botones ("Abrir", "Cancelar") los pone Windows en el idioma del sistema; Sona solo controla el título, el texto del botón principal y los nombres de los filtros.
3. `electronLanguages` en un empaquetado real de Sona (se probó quitando ficheros `.pak` de una copia de Electron, que es lo que hace esa opción).
4. FormatJS y Lingui no se instalaron: se comparan con su documentación, sus dependencias y sus versiones.

---

## Opciones consideradas

### 1. Librería

| | **i18next 27 + react-i18next 18** | FormatJS: react-intl 12 | Lingui 6 | Solución propia mínima |
|---|---|---|---|---|
| Versión y licencia | i18next 27.2.11 (2026-12-04), react-i18next 18.0.3 (2026-11-19); MIT | 12.2.3 (2026-12-01); BSD-3-Clause | 6.12.0 (2026-11-03); MIT | — |
| Descargas/semana | **38,8 M / 28,7 M** | 5,4 M | 2,9 M (`@lingui/core`) | — |
| React 19 / TS 6 | `react >= 18`, `typescript ^5 \|\| ^6 \|\| ^7` (declarado); **probado** | `react >= 18` (declarado) | `react ^19` (declarado) | Sí |
| Vite 8 | Sin plugin | Sin plugin (opcional, para compilar mensajes) | Necesita **`@lingui/vite-plugin` + macro de Babel** (`@rolldown/plugin-babel`, `@babel/core`) y un paso de extracción/compilación | Sin plugin |
| Formato de mensajes | Propio (`{{name}}`, sufijos `_one`/`_many`/`_other` de CLDR) | **ICU MessageFormat** (`{count, plural, one {…} other {…}}`) | ICU (escrito con macros en el código) | A medida |
| Claves tipadas | **Sí, sin generar código**: claves, placeholders y `count` (probado) | Ids como `string`; tipado parcial con declaraciones extra | Los textos están en el código (el id se genera); tipado por la macro | Sí, si se escribe |
| Plurales y formatos | `Intl.PluralRules` y `Intl.NumberFormat` (`{{count, number}}`) | Los más completos (ICU: plural, select, número, fecha dentro del mensaje) | ICU | Hay que escribirlos |
| Herramientas | `i18next-cli` (lint de textos sin traducir, probado; `status`, `sync`, `types`) | `@formatjs/cli` (extraer, compilar) | CLI propia | Ninguna |
| Uso en `main` (Node, sin React) | **El mismo `i18next`** | `@formatjs/intl` | `@lingui/core` | Sí |
| Popularidad/empleabilidad | **La más usada con mucha diferencia** en React y en Node | Segunda; muy usada en empresas grandes | Nicho creciente | Ninguna |

**Elegida: i18next + react-i18next.** Encaja igual de bien o mejor que las otras (el tipado de claves y placeholders sin generar código es el mejor de las cuatro para este proyecto) y es, con diferencia, la más demandada. FormatJS tiene el formato de mensajes más potente (ICU), pero con dos idiomas y una interfaz de escritorio no hace falta, y el tipado es más débil. Lingui añade Babel al *build* de Vite 8, que hoy no usa Babel. Una solución propia obligaría a escribir plurales, interpolación y cambio de idioma en React, y no aporta experiencia profesional.

### 2. Formato de los catálogos

| | **Módulos TypeScript (`as const`)** | JSON |
|---|---|---|
| Tipado de claves y placeholders | Directo (los valores son literales; probado) | Los valores se importan como `string`: para tipar placeholders hay que generar un `.d.ts` (`i18next-cli types`) |
| Paridad de claves entre idiomas | **En compilación** (`satisfies CatalogShape`, probado) + test | Solo con test o herramienta |
| Comentarios para quien traduce | Sí | No |
| Plataformas de traducción externas | Peor | Mejor (no se van a usar: dos idiomas, escritos por los agentes y la autora) |

**Elegido: TypeScript.**

### 3. Cómo se elige el idioma

| | Solo el del sistema | Solo un selector | **Los dos: "Usar el idioma del sistema" por defecto + selector en Ajustes** |
|---|---|---|---|
| Primera vez | Acierta casi siempre | Hay que elegir | Acierta casi siempre |
| Probar la app en inglés sin cambiar Windows | No | Sí | **Sí** |
| Coste | Mínimo | Bajo | Bajo |

**Elegida: los dos.**

### 4. Idioma de los *prompts* de la IA

| | **Un solo *prompt* en inglés + bloque de "idioma de salida" por idioma** | Dos *prompts* completos (es y en-GB) | Solo en español |
|---|---|---|---|
| Mantenimiento | Una versión de cada instrucción | Dos versiones que se desincronizan | Una |
| Calidad | Los modelos siguen igual de bien instrucciones en inglés y responden en el idioma pedido | Igual | Igual |
| Coherencia con los esquemas (ids en inglés, ADR 0008 D3) | Total | — | Mezcla |

**Elegida: un *prompt* en inglés + bloque de idioma de salida.**

---

## Decisión

### D1. Dependencias

- `dependencies`: `i18next@^27.2.11` (lo usan el renderer y `main`) y `react-i18next@^18.0.3` (solo el renderer; Vite lo empaqueta).
- `devDependencies`: `i18next-cli@^1.97.0` (solo para `lint`).
- Nada más: los formatos usan `Intl`, que ya está en Chromium y en Node con todos los datos de idioma (probado).

### D2. Idiomas, preferencia e idioma efectivo (`src/shared/i18n/`)

Código **puro** (sin Electron, React ni DOM), compartido por `main` y el renderer:

```ts
// src/shared/i18n/locales.ts
export const SUPPORTED_LOCALES = ['es', 'en-GB'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const LOCALE_PREFERENCES = ['system', ...SUPPORTED_LOCALES] as const
export type LocalePreference = (typeof LOCALE_PREFERENCES)[number]
/** Idioma si el sistema no tiene ni español ni inglés (pregunta 1). */
export const FALLBACK_LOCALE: Locale = 'en-GB'
/** Catálogo de referencia: se escribe primero y los demás se comparan con él. */
export const SOURCE_LOCALE: Locale = 'es'

/**
 * Idioma efectivo. Si la preferencia es 'system', recorre los idiomas del sistema
 * por orden y elige el primero cuyo idioma sea `es` (cualquier región: es-ES, es-MX,
 * es-419 → 'es') o `en` (cualquier región: en-US, en-GB, en-IE → 'en-GB').
 * Si ninguno coincide, FALLBACK_LOCALE.
 */
export function resolveLocale(preference: LocalePreference, systemLanguages: readonly string[]): Locale
```

- Se usa `app.getPreferredSystemLanguages()`, **no** `app.getLocale()`: funciona antes de `ready` y no le afecta el `--lang` que fija la propia app (probado).
- Tests de `resolveLocale` (proyecto `node`): `['es-ES','en-GB']` → `es`; `['en-US']` → `en-GB`; `['de-DE','en-GB']` → `en-GB`; `['de-DE']` → `FALLBACK_LOCALE`; `['es-419']` → `es`; `[]` → `FALLBACK_LOCALE`; preferencia `'en-GB'` con sistema español → `en-GB`.

**Preferencias** (tabla `settings` de la ADR 0002, clave/valor):

| Clave | Valores | Por defecto | Notas |
|---|---|---|---|
| `ui.locale` | `system` \| `es` \| `en-GB` | `system` | |
| `music.noteNaming` | `solfege` \| `letters` | `solfege` | Solo se aplica y se muestra en `es` (`terminologia.md` §9, decisión 2). En `en-GB` siempre letras. |
| `music.chordNaming` | `american` \| `latin` | `american` | Solo en `es`. Prioridad baja: el selector puede llegar en la F3 con el cifrado sobre el pentagrama (§9, decisión 1). |

**Cambio de idioma sin reiniciar:** los textos de la interfaz, los formatos y la notación cambian al momento (`i18n.changeLanguage`, probado). Lo único que espera al siguiente arranque son los textos internos de Chromium (los globos de validación de formularios nativos y los controles nativos como `<input type="date">`). Para que no se note, `front` **no usa la validación nativa** de formularios (`noValidate` y mensajes propios) ni controles de fecha nativos. No se pide reiniciar.

### D3. Arranque y `--lang` (`back`)

En `src/main/index.ts`, **antes de `app.whenReady()`**:

1. Abrir la base de datos (better-sqlite3 es síncrono; `app.getPath('userData')` ya funciona, probado) y leer `ui.locale`. Si falla la lectura, `system`.
2. `effectiveLocale = resolveLocale(preference, app.getPreferredSystemLanguages())`.
3. `app.commandLine.appendSwitch('lang', effectiveLocale)`. Así Chromium y `navigator.language` coinciden con la app desde el arranque (probado).
4. Inicializar la instancia de i18next de `main` (D5) con `effectiveLocale`.

Al cambiar `ui.locale` (D4), `main` recalcula el idioma efectivo, lo guarda en memoria, llama a `changeLanguage` en su instancia y devuelve el nuevo valor. El `--lang` se actualiza en el siguiente arranque.

### D4. Contrato IPC: dominio `i18n` (según la ADR 0008, sin implementar aquí)

```ts
// channels.ts
i18n: { getSettings: 'i18n:getSettings', setSettings: 'i18n:setSettings' }

// src/shared/i18n/schema.ts (zod; lo importa contract.ts)
export const I18nSettingsSchema = z.object({
  localePreference: z.enum(LOCALE_PREFERENCES),
  effectiveLocale: z.enum(SUPPORTED_LOCALES),
  systemLanguages: z.array(z.string()),   // para mostrar "Idioma del sistema (español)" en Ajustes
  noteNaming: z.enum(['solfege', 'letters']),
  chordNaming: z.enum(['american', 'latin'])
})

// contract.ts
'i18n:getSettings': { input: z.void(), output: I18nSettingsSchema, errors: [] },
'i18n:setSettings': {
  input: z.strictObject({
    localePreference: z.enum(LOCALE_PREFERENCES).optional(),
    noteNaming: z.enum(['solfege', 'letters']).optional(),
    chordNaming: z.enum(['american', 'latin']).optional()
  }),
  output: I18nSettingsSchema,
  errors: []
}
```

- Mismo patrón que `ai.setSettings` (ADR 0006 D10): `window.sona.i18n.getSettings()` y `window.sona.i18n.setSettings({ … })`.
- Sin evento: hay una sola ventana y el cambio lo inicia siempre el renderer, que recibe el resultado.
- `main` es la **única fuente de verdad** del idioma efectivo: las funciones de `main` que dependen del idioma (diálogos, IA, exportar) lo leen de su propio estado, **nunca** de un parámetro enviado por el renderer.

### D5. Catálogos

**Renderer (`front`):**

```
src/renderer/src/i18n/
  index.ts            createI18n(locale): i18n  (instancia nueva, sin global)
  i18next.d.ts        CustomTypeOptions { defaultNS: 'common'; resources: typeof es }
  types.ts            CatalogShape (mismas claves base que `es`; formas de plural libres)
  format.ts           useFormatters(): formateadores Intl del idioma actual (D7)
  locales/
    es/index.ts       export const es = { common, errors, settings, … } as const
    es/common.ts      export const common = { … } as const
    es/errors.ts
    en-GB/index.ts    export const enGB = { … } as const satisfies CatalogShape
    en-GB/common.ts
    …
```

- **Un *namespace* por área**, que se crea cuando llega la pantalla: `common`, `errors`, `settings`, `library`, `songProfile`, `editor`, `ai`… El nombre del fichero es el del *namespace*.
- **Claves:** en inglés, `camelCase`, por significado y no por texto (`saveButton`, no `guardar`). Si en español una palabra tiene dos sentidos, son **dos claves** (`terminologia.md` §0.5: `bar` y `timeSignature`, `handLeftShort` y la nota mi…).
- **Plurales:** sufijos CLDR `_one`, `_many`, `_other` en `es` y `_one`, `_other` en `en-GB` (probado). El número siempre con `{{count, number}}` para que tenga separadores.
- **Placeholders:** `{{nombre}}`. Las cantidades se pasan **ya formateadas** con D7 (`{{limit}}` recibe `"5,00 €"`) o con un formato de i18next (`{{count, number}}`). Nunca se concatenan trozos de frase en el código.
- Configuración de la instancia: `fallbackLng: 'es'` (SOURCE_LOCALE), `supportedLngs: SUPPORTED_LOCALES`, `initAsync: false` (recursos en el *bundle*, sin carga diferida: dos idiomas pesan poco), `interpolation.escapeValue: false` (React ya escapa), `returnNull: false`.
- Los catálogos se **empaquetan** (no se descargan ni se leen del disco), así que la CSP no cambia.

**`main` (`back`):** el mismo esquema en `src/main/i18n/` (`createMainI18n(locale)`, `locales/es.ts`, `locales/en-GB.ts`) con una sola instancia de i18next sin React. Solo contiene textos que muestra `main` (D6).

**Compartido (`src/shared/i18n/`):** `locales.ts` (D2), `schema.ts` (D4) y `catalog.ts`, con la función pura `checkCatalogParity(catalogs, sourceLocale)` que usan los tests de los dos lados. **`src/shared` no tiene catálogos de interfaz.**

**Garantía en CI** (se ejecuta con `npm run test` y `npm run typecheck`, sin pasos nuevos salvo el *lint*):

1. **Typecheck:** `en-GB` hace `satisfies CatalogShape` → si le falta o le sobra una clave, no compila. Las llamadas a `t()` con una clave inexistente, sin un placeholder o sin `count` no compilan (`strictInterpolationChecks`).
2. **Test de paridad** (`src/renderer/src/i18n/catalog.test.ts` y `src/main/i18n/catalog.test.ts`), con `checkCatalogParity`: las mismas claves base en los dos idiomas; los **mismos placeholders** en cada clave (por nombre, sin contar el formato); en las claves con plural, exactamente las categorías de `new Intl.PluralRules(locale).resolvedOptions().pluralCategories`; ningún texto vacío.
3. **Test de ortografía británica** (`en-GB`): una lista de palabras prohibidas (D11) recorre todos los textos de `en-GB`.
4. **`npm run i18n:lint`** (`i18next-cli lint`, sale con código 1 si encuentra textos escritos a mano en JSX o en atributos visibles). Configuración en `i18next.config.ts` en la raíz, con `ignore` para los tests. Se añade al CI.

### D6. Textos de `main` e instalador (`back`)

| Qué | Cómo |
|---|---|
| **Menús nativos** | Empaquetada no hay menú (`Menu.setApplicationMenu(null)`), y no cambia. Si se añade un menú (o un menú contextual), **cada elemento lleva `label`** del catálogo de `main`, también los que usan `role`: Electron deja sus etiquetas en inglés americano sea cual sea el idioma (probado). |
| **Diálogos de abrir y guardar** (ADR 0005) | `title`, `buttonLabel` y `filters[].name` del catálogo de `main` ("Partitura MusicXML" / "MusicXML score"). Los botones del propio diálogo los pone Windows en el idioma del sistema; no se pueden cambiar. `defaultPath` con el nombre del arreglo (dato de la usuaria, sin traducir). |
| **`dialog.showMessageBox`** | `message`, `detail` y `buttons` del catálogo de `main`. |
| **Notificaciones** (si llegan) | `title` y `body` del catálogo de `main`. |
| **Título de la ventana** | "{pantalla} · Sona" ("Mi librería · Sona" / "My library · Sona"): lo pone el renderer con `document.title` al cambiar de pantalla y Electron lo copia a la ventana. Antes de que cargue el renderer, "Sona". *Modificado el 2026-12-07 por la ADR 0015: antes decía "Sona" fijo; la autora eligió el título por pantalla (WCAG 2.4.2).* |
| **`locales/` de Electron** | En `electron-builder.yml`: `electronLanguages: [es, en-GB, en-US]` (en-US como reserva de Chromium). Ahorra unos 47 MB sin comprimir (probado quitando los `.pak`). |
| **Instalador NSIS** | `nsis.installerLanguages: [en_US, es_ES]` y `nsis.multiLanguageInstaller: true`, sin selector (`displayLanguageSelector: false`). **`en_GB` no se puede usar** (no compila, probado). El instalador toma el idioma de Windows; si no es español, sale en inglés. Es independiente de la preferencia de la app (se ejecuta antes de que exista). |

`back` comprueba con `npm run build:win` que el instalador se genera y anota en el PR en qué idioma sale.

### D7. Formatos con `Intl` (`front`, en `src/renderer/src/i18n/format.ts`)

Regla: **todo número, fecha, moneda, lista o unidad visible se formatea con `Intl` y el idioma efectivo**, nunca a mano ni con el idioma por defecto. `useFormatters()` devuelve funciones memorizadas por idioma:

| Función | Implementación | `es` | `en-GB` |
|---|---|---|---|
| `eur(n)` | `NumberFormat(locale, { style: 'currency', currency: 'EUR' })` | `0,15 €` | `€0.15` |
| `usd(n)` | `currency: 'USD', currencyDisplay: 'code'` (el símbolo `$` es ambiguo y `US$` es raro) | `0,15 USD` | `USD 0.15` |
| `number(n, options?)` | `NumberFormat(locale, options)` | `1234` · `12.345` | `1,234` |
| `percent(n)` | `style: 'percent'` | `80 %` | `80%` |
| `date(iso)` | `DateTimeFormat(locale, { dateStyle: 'medium' })` | `4 dic 2026` | `4 Dec 2026` |
| `dateNumeric(iso)` | `{ day: '2-digit', month: '2-digit', year: 'numeric' }` (p. ej. el tipo de cambio de la ADR 0006 D8) | `04/12/2026` | `04/12/2026` |
| `relative(iso)` | `RelativeTimeFormat(locale, { numeric: 'auto' })` | `ayer` | `yesterday` |
| `duration(ms)` | `DurationFormat(locale, { style: 'digital' })` para tiempos de grabación | `0:03:05` | `0:03:05` |
| `list(items)` | `ListFormat(locale, { type: 'conjunction' })` | `A, B y C` | `A, B and C` |
| `fileSize(bytes)` | `style: 'unit'`, `unit: 'megabyte'` | `1,5 MB` | `1.5 MB` |
| `compare` | `Collator(locale, { sensitivity: 'base' })` para ordenar la librería | `Álbum` junto a `abeto` | — |

- **Fechas:** se guardan en ISO 8601 UTC (ADR 0002, 0008 D3) y se muestran en la zona horaria del sistema.
- **Moneda:** la interfaz muestra euros y, donde la ADR 0006 lo pide, dólares; las cifras llegan calculadas de `main` (ADR 0006 D10). El texto "aprox." va en el catálogo.
- **BPM:** "BPM" en las etiquetas de los dos idiomas y `♩ = 90` en la partitura (`terminologia.md` §9, decisión 7).
- ESLint en `src/renderer/**`: `no-restricted-syntax` para `toLocaleString`, `toLocaleDateString` y `toLocaleTimeString` (usan el idioma por defecto) con el mensaje "Usa useFormatters() (ADR 0012 D7)".
- `<html lang>`: `front` lo actualiza con el idioma efectivo al arrancar y al cambiarlo (lectores de pantalla, separación de palabras). En `index.html` queda `lang="es"` como valor inicial.

### D8. Formateo musical (`src/shared/music/format/`)

El contenido lo define [`terminologia.md`](../musica/terminologia.md) (§1–7, tablas de equivalencias, y §8, operaciones y casos límite). Esta ADR fija la forma técnica:

- **Módulo puro en `src/shared/music/format/`**, separado de los catálogos de i18next. Lo usan el renderer (pantallas y partitura) y `main` (exportar, D10). Implementa `front`; `back` lo consume.
- **Sus tablas de términos son propias** (`terms/es.ts`, `terms/en-GB.ts`: nombres de notas, figuras, tonalidades, modos, intervalos, calidades de acorde, secciones, técnicas…), en TypeScript, con el mismo test de paridad de D5. Así la terminología musical no se mezcla con los textos de pantallas y se puede usar sin React ni i18next.
- **API** (nombres orientativos; los casos de `terminologia.md` §8 son los tests):

```ts
export interface MusicFormatOptions {
  locale: Locale
  noteNaming: 'solfege' | 'letters'   // en 'en-GB' se ignora: siempre letras
  chordNaming: 'american' | 'latin'   // en 'en-GB' se ignora: siempre americano
}
export type TextContext = 'label' | 'inline' | 'long'   // etiqueta, texto corrido, forma larga accesible

export function createMusicFormatter(options: MusicFormatOptions): MusicFormatter
interface MusicFormatter {
  pitch(spelling: Spelling, opts?: { context?: TextContext; octave?: boolean; explicitNatural?: boolean }): string
  key(key: { tonic: string; mode: Mode }, context?: TextContext): string
  chord(symbol: string, context?: TextContext): string          // símbolo ASCII validado por Tonal
  duration(d: { base: number; dots: number; tuplet?: Tuplet }, opts?: { rest?: boolean }): string
  tempo(t: { bpm: number; beatUnit: Duration }, context: 'score' | 'text'): string
  bar(n: number): string
  barRange(from: number, to: number): string
  range(low: Spelling, high: Spelling): string                   // "la3 – mi5 (una 12.ª)"
  interval(from: Spelling, to: Spelling): string
  section(s: { type: SectionType; occurrence: number }): string  // "Estribillo 2"
  hand(h: 'left' | 'right', short?: boolean): string
  term(id: MusicTermId): string                                   // técnicas, patrones, pedal…
}
export function parsePitchInput(text: string, options: MusicFormatOptions): Spelling | null
export function parseChordInput(text: string, options: MusicFormatOptions): string | null // → ASCII
```

- **Relación con Tonal:** Tonal trabaja **siempre con los datos neutros** (letras y `#`/`b` en ASCII): analiza, transporta, detecta acordes y calcula intervalos y grados. El formateador recibe ese resultado y lo convierte en texto (solfeo o letras, ♯ ♭ ♮ 𝄪 𝄫, mayúsculas según el contexto). La entrada de texto hace el camino inverso (`parse…Input` → ASCII → Tonal valida). Tonal nunca ve "fa♯" ni "Lam".
- **Relación con VexFlow:** VexFlow dibuja las notas, las figuras y las alteraciones con su fuente musical (SMuFL): **no depende del idioma**. Solo los **textos** que se escriben sobre el pentagrama pasan por el formateador: cifrado (F3, `ChordSymbol`, con `chordNaming`), indicación de tempo, "Con pedal" / "With pedal" (F3). La maquetación (ADR 0003) recibe esos textos ya formateados y la caché de anchos se invalida al cambiar de idioma o de `noteNaming`/`chordNaming`.
- **En el renderer:** `useMusicFormatter()` crea el formateador con el idioma efectivo y las preferencias de D4, memorizado.
- **Plurales en el formateador** ("1 compás / 2 compases"): con `Intl.PluralRules`, igual que i18next.
- **Glifos** (petición del `musicologo`): en `styles.css`, `font-family: "Segoe UI", "Segoe UI Symbol", sans-serif` para la interfaz, y una clase `.music-text` con `"Segoe UI Symbol"` primero para las etiquetas con alteraciones, para que ♯ ♭ ♮ 𝄪 𝄫 salgan de la misma fuente (probado: Segoe UI no tiene ♭ ♮ 𝄪 𝄫). La alternativa en texto (`♯♯`, `♭♭`, `terminologia.md` §1.2) queda como opción del formateador (`asciiFallback`) por si un día cambia la fuente; hoy no hace falta.

### D9. IA (Claude)

- **Idioma de salida = idioma efectivo de la interfaz en el momento de la petición**, que lee la pasarela de IA (`AiGateway`, ADR 0006 D1) del estado de `main`.
- **Prompts del sistema en inglés, una sola versión**, en `src/main/ai/prompts/`. Al final del *system prompt* se añade el **bloque de idioma de salida** de cada idioma (`src/main/ai/prompts/outputLanguage.ts`), con el contenido de `terminologia.md` §8 ("Textos del LLM"): español de España con solfeo en minúscula y octava científica (o letras si `noteNaming = 'letters'`), o British English con su terminología. El bloque va **después** de la parte común para no romper la caché de *prompts* compartida (ADR 0006 D6).
- **Los campos estructurados no dependen del idioma**: acordes en ASCII americano, ids de técnica, `type` de sección y `boldness` con su vocabulario cerrado (esquemas de zod, ADR 0008 D3). Las secciones se piden **solo con `type` y `occurrence`**, sin `label`: la etiqueta la genera el formateador (`terminologia.md` §6).
- **Lo generado se guarda con su idioma y no se traduce:** columna nueva `locale` (`es` \| `en-GB`) en `song_field_values` (ADR 0002) para los textos libres (contexto, explicaciones). Si el idioma guardado no es el actual, la interfaz muestra "Generado en inglés" / "Generated in Spanish" junto al botón "Regenerar" (H-035 CA3). No se regenera nunca de forma automática.
- **Coste:** el bloque de idioma son unos 100 tokens de entrada (despreciable). Las respuestas en español suelen usar algo más de tokens de salida que en inglés; para que la estimación de la ADR 0006 (D3, mediana por `feature`) no mezcle idiomas, `ai_usage` añade la columna `locale` y el recalibrado usa la mediana por `feature` **y** `locale` cuando haya ≥ 5 registros de esa pareja (si no, la de la `feature`).

### D10. Documentos y datos de la usuaria: no se traducen

**Nunca se traducen:** partituras (el documento es neutro, `terminologia.md` §0), títulos, artistas, nombres de arreglos, notas, letras (LRCLIB), metadatos de MusicBrainz y GetSongBPM, ficheros importados y cualquier texto que haya escrito o editado la autora (incluido un `label` de sección editado a mano).

**Excepciones** (textos que **genera** la app):

| Caso | Regla |
|---|---|
| Etiquetas calculadas (sección "Estribillo 2", tonalidad, nombres de notas, figuras) | No se guardan: se formatean al mostrarlas, así que cambian con el idioma. |
| Nombres por defecto al crear algo ("Arreglo 1", "Toma 3") | Se generan en el idioma actual y desde ese momento son datos de la usuaria: no cambian al cambiar de idioma. |
| Textos de la IA | Se guardan con su `locale` (D9). |
| **Exportar MusicXML y MIDI** (ADR 0005) | Los textos generados salen **en el idioma de la interfaz al exportar**: nombres de pista MIDI ("Mano derecha" / "Right hand"), `<words>` de "Con pedal" / "With pedal" (F3). Los conversores de `src/shared/formats/` reciben `{ locale }` y sacan los textos del formateador musical (D8), no de los catálogos de la interfaz. `<part-name>` es "Piano" en los dos idiomas. Los títulos (`<work-title>`, `<movement-title>`) son datos de la usuaria. |
| Contexto de Wikipedia (ADR 0001 D5) | Se consulta primero la edición del idioma efectivo y, si no hay artículo, la otra; se guarda con su `locale` como los textos de la IA. |

### D11. Guía de estilo de los catálogos

**Español (`es`):** español de España; tuteo ("Vuelve a intentarlo", como ya hacen los textos actuales); sin "por favor" en los botones; comillas latinas o inglesas como en los textos actuales; términos musicales de `terminologia.md`.

**Inglés británico (`en-GB`):**
- **Terminación -ise** (decisión 5 de la autora): *quantise, harmonise, organise, customise, synchronise, recognise, analyse*. Coherente en todo el catálogo.
- Ortografía británica: *colour, behaviour, favourite, centre, catalogue, grey, cancelled, travelled, licence* (sustantivo) / *license* (verbo), *programme* (pero *program* de ordenador), *dialogue*.
- Terminología musical británica de `terminologia.md` (*bar, stave, crotchet, quaver*…). La columna "en-US (evitar)" de su §7 forma parte de la lista prohibida.
- Fechas `4 Dec 2026`, sin coma de Oxford en listas (lo que da `Intl`).

**Test de palabras prohibidas** (`src/renderer/src/i18n/britishSpelling.test.ts` y el mismo en `main` y en las tablas del formateador): recorre los textos de `en-GB` y falla con cualquier palabra de una lista en `src/shared/i18n/forbiddenEnUs.ts`, que incluye:
- la expresión `/\b\w+(?:iz(?:e|es|ed|ing|ation|ations))\b/i` con una lista de excepciones (*size, prize, seize, capsize, citizen*…);
- palabras sueltas: *color, behavior, favorite, center, catalog, gray, canceled, traveled, program* (si no va con *computer*), *analyze*;
- términos musicales en-US de `terminologia.md` §7: *measure, staff, quarter note, eighth note, half note, whole note, pickup, leading tone, half step, whole step, cut time, deceptive cadence, half cadence, pedaling*…

`cspell` no se adopta: con el diccionario británico acepta -ize (probado).

### D12. Migración (por territorio)

**`back` (`src/main/`, `src/preload/`, `src/shared/`, configuración):**
1. `npm install i18next react-i18next` y `npm install -D i18next-cli` **desde Windows**.
2. `src/shared/i18n/`: `locales.ts` (con `resolveLocale` y sus tests), `schema.ts`, `catalog.ts` (`checkCatalogParity` y tests), `forbiddenEnUs.ts`.
3. Canales `i18n:getSettings` e `i18n:setSettings` (D4) con sus *fixtures*, handlers y tests; preferencias en `settings` con sus valores por defecto.
4. Arranque con `--lang` (D3) y `src/main/i18n/` (vacío salvo lo que use `main`; los diálogos de la ADR 0005 ya nacen traducidos).
5. Columnas `locale` en `song_field_values` y `ai_usage` en la migración donde se creen esas tablas (ADR 0002, 0006).
6. `electron-builder.yml`: `electronLanguages` y la configuración NSIS de D6.
7. `i18next.config.ts`, *script* `i18n:lint` en `package.json` y paso en el CI. Regla de ESLint de D7.
8. Avisar a `front` de los canales nuevos (ADR 0008: cambio en `src/shared/`).

**`front` (`src/renderer/`, más el formateador de `src/shared/music/format/`):**
1. `src/renderer/src/i18n/` (D5) con `common` y `errors`, en `es` y `en-GB`.
2. `main.tsx`: antes de `render`, `await window.sona.i18n.getSettings()`; con el resultado, `createI18n(effectiveLocale)`, `<I18nextProvider>`, `document.documentElement.lang`. Si la llamada falla, `resolveLocale('system', navigator.languages)`.
3. **`errorMessages.ts`:** los textos pasan al *namespace* `errors` (una clave por código: `errors.codes.NOT_FOUND`, `errors.codes.CONFIRMATION_REQUIRED`…; `errors.generic`; las etiquetas de las acciones en `errors.actions.*`). El mapa sigue siendo exhaustivo por tipo (`Record<IpcErrorCode, …>`), pero cada traductor recibe además `t` y los formateadores de D7: `(error, { t, fmt }) => UiErrorMessage`. `GENERIC_ERROR_TEXT` desaparece (se usa `t('errors:generic')`). Se quitan `formatUsd`/`formatEur` con `'es-ES'` fijo. `getErrorMessage(error, { t, fmt })` y un *hook* `useErrorMessage()`.
4. `App.tsx`: "Versión", "Web MIDI", "disponible", "no disponible" al catálogo `common`.
5. Selector en Ajustes (P7): "Idioma: Idioma del sistema (español) / Español / English (UK)" (los nombres de cada idioma escritos en su propio idioma) y, solo en español, "Nombres de las notas: do re mi / C D E". Al cambiar: `setSettings`, `i18n.changeLanguage(effectiveLocale)` y `<html lang>`.
6. `src/shared/music/format/` (D8) con los casos de `terminologia.md` §8 como tests, y `useMusicFormatter()`.
7. Fuentes de D8 en `styles.css`.

### D13. Tests (ADR 0011)

- **Ayuda de render:** `src/renderer/src/test/render.tsx` → `renderWithProviders(ui, { locale = 'es', noteNaming = 'solfege' } = {})`. Crea **una instancia nueva** con `createI18n(locale)` en cada test (sin estado global entre tests) y la pasa con `<I18nextProvider>`, más el proveedor de preferencias musicales. Todos los tests de componentes la usan en lugar de `render`.
- **Claves que faltan:** en los tests, la instancia se crea con `saveMissing: true` y un `missingKeyHandler` que **lanza**: una clave dinámica que no existe hace fallar el test en lugar de mostrar la clave.
- **Los dos idiomas:** las pantallas y los mensajes de error se prueban con `describe.each(SUPPORTED_LOCALES)` y el texto esperado escrito a mano en cada idioma (por ejemplo `['es', '0,15 USD']`, `['en-GB', 'USD 0.15']`). No se compara con `t('…')`: así un texto mal traducido o un formato equivocado sí se detecta. El resto de tests de componentes usa `es` por defecto.
- **Cambio de idioma:** un test de Ajustes con `user-event` comprueba que, al elegir English (UK), se llama a `setSettings` (con `createSonaMock`) y la pantalla cambia sin recargar.
- **Puros (proyecto `node`):** `resolveLocale`, `checkCatalogParity` (D5), palabras prohibidas (D11), formateador musical (`terminologia.md` §8, incluidos los casos límite: si♯3, do♭4, si𝄪3, do-1, `Cm7b5`, latino `Si♭/Re`…), conversores de exportación con `locale` en los dos idiomas.
- `errorMessages.test.ts` pasa a recorrer `IPC_ERROR_CODES × SUPPORTED_LOCALES` y comprueba los formatos de cada idioma.

---

## Consecuencias

**Positivas**
- La interfaz completa en español y en inglés británico, con cambio inmediato y sin reiniciar.
- Claves, placeholders y plurales comprobados por el compilador y por tests: es difícil dejar un texto sin traducir o un placeholder roto.
- El modelo musical sigue sin idioma; un solo formateador alimenta la interfaz, la partitura, la exportación y la IA.
- i18next es la librería de i18n más demandada en React y en Node.
- Electron empaquetado pesa unos 47 MB menos (sin comprimir) al llevar solo tres idiomas de Chromium.

**Negativas / costes**
- Todos los textos nuevos se escriben dos veces (es y en-GB). Los agentes `front` y `back` lo hacen en el mismo PR.
- Cada componente con texto pasa por `useTranslation`, y los tests por `renderWithProviders`.
- El instalador no está en inglés británico (NSIS no lo tiene) y los botones de los diálogos de Windows siguen el idioma del sistema.
- La lista de palabras prohibidas hay que mantenerla a mano.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Se cuela ortografía americana o un término en-US | Test de palabras prohibidas (D11) y revisión en PR |
| Un texto escrito a mano en un componente | `i18n:lint` en CI |
| Cambios incompatibles de i18next (cada versión mayor cambia valores por defecto) | Versión fijada con `^27`; Dependabot propone las mayores aparte; los tests de tipos y de paridad avisan |
| Textos de la IA guardados en un idioma y la interfaz en otro | Columna `locale` y aviso con "Regenerar" (D9) |
| `es` sin la forma `_many` en un plural | Test de paridad con `Intl.PluralRules` (D5, probado) |

---

## Respuestas de la autora (2026-12-05)

La autora aceptó todas las recomendaciones.

1. **Idioma por defecto si Windows no está ni en español ni en inglés** (por ejemplo, solo en alemán). Opciones: inglés británico o español. **Respuesta: inglés británico**, que es lo que entiende más gente y la convención habitual. A ti no te afecta: tu Windows está en español y la app arrancará en español.
2. **¿El selector de idioma incluye "Usar el idioma del sistema" como opción por defecto?** **Respuesta: sí**, y además "Español" y "English (UK)" para fijarlo a mano.
3. **Instalador:** NSIS no tiene inglés británico (probado). Opciones: instalador en inglés estándar (con ortografía americana solo en una página de licencia que Sona no muestra) y español según el idioma de Windows, o solo en español. **Respuesta: inglés y español según el idioma de Windows.**
4. **Textos de la IA ya generados al cambiar de idioma:** se muestran en el idioma en que se generaron, con el aviso y el botón "Regenerar", sin regenerar solos (cuesta dinero, ADR 0006). **Respuesta: así.** La alternativa sería regenerar en bloque al cambiar de idioma, con el coste correspondiente.
5. **Fuente de Wikipedia para el contexto:** primero la edición en el idioma de la interfaz y, si no hay artículo, la otra. **Respuesta: así.** (Para canciones en inglés, la Wikipedia en español a veces tiene menos información; el contexto lo resume la IA igualmente en tu idioma.)

---

## Fuentes (consultadas el 2026-12-05)

- i18next, guía de migración (v24–v27: `strictInterpolationChecks` por defecto, `fallbackLng` sin valor por defecto, `compatibilityJSON` eliminado, Node ≥ 22): https://www.i18next.com/misc/migration-guide
- i18next, TypeScript (`CustomTypeOptions`): https://www.i18next.com/overview/typescript · Plurales: https://www.i18next.com/translation-function/plurals · Formatos: https://www.i18next.com/translation-function/formatting
- react-i18next: https://react.i18next.com
- i18next-cli (`lint`, `status`, `sync`, `types`): https://github.com/i18next/i18next-cli
- FormatJS / react-intl: https://formatjs.github.io · Lingui (`@lingui/vite-plugin` y su dependencia de Babel): https://lingui.dev
- Electron, `app` (`getLocale`, `getSystemLocale`, `getPreferredSystemLanguages`, `getLocaleCountryCode`): https://www.electronjs.org/docs/latest/api/app · Opciones de línea de comandos (`--lang`): https://www.electronjs.org/docs/latest/api/command-line-switches
- electron-builder, opciones de NSIS (`installerLanguages`, `multiLanguageInstaller`, `displayLanguageSelector`) y `electronLanguages`: esquema `scheme.json` y `out/targets/nsis/nsisLang.js` de `app-builder-lib` 26.18.0 (comprobado en el paquete); https://www.electron.build/nsis
- CLDR, reglas de plural (español: `one`, `many`, `other`): https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html
- RAE, *Ortografía* (números de cuatro cifras sin separador; símbolo de euro detrás con espacio): https://www.rae.es/ortografía
- Terminología musical y estilo de los textos del LLM: [`docs/musica/terminologia.md`](../musica/terminologia.md)
- Versiones y descargas: `npm view` y `https://api.npmjs.org/downloads/point/last-week/<paquete>` (i18next, react-i18next, react-intl, @formatjs/intl, @lingui/core, @lingui/react, @lingui/vite-plugin, typesafe-i18n, i18next-cli, cspell, @cspell/dict-en-gb-mit, eslint-plugin-i18next).
