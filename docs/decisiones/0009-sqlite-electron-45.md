# 0009 — SQLite en Electron 45: better-sqlite3 13 (Node-API) sin recompilar, y Node 24 en desarrollo
Estado: aceptada
Fecha: 2026-12-04 (propuesta), 2026-12-05 (aceptación), 2026-12-05 (actualización: nota en D5 sobre el migrador de la ADR 0013)

> Documento del agente `arquitecto`. **Precisa** la ADR 0001 (D7) sin sustituirla: se mantienen SQLite, `better-sqlite3` y Drizzle. Cambia **cómo** se instala el módulo nativo y fija la versión de Node de desarrollo. También corrige una suposición de la D7: `node:sqlite` **no** se puede usar hoy "sin cambiar Drizzle".
> **Probado de verdad el 2026-12-04** en el PC de la autora (Windows 11 x64), en carpetas temporales de `%TEMP%`, **fuera del repo** y sin tocar su `package.json` ni su `node_modules`. Los resultados están en "Pruebas realizadas".

---

## Contexto

- La ADR 0001 (D7) eligió `better-sqlite3` + Drizzle y dejó **[sin verificar]** si `node:sqlite` estaba disponible y estable en el Node de Electron 45.
- El andamiaje ejecuta `electron-builder install-app-deps` en el `postinstall` para recompilar los módulos nativos para Electron (todavía no hay ninguno instalado).
- Hasta la versión 12, `better-sqlite3` era un módulo nativo ligado al **ABI** de cada versión de Node/Electron. Había que descargar un binario precompilado para esa versión exacta de Electron o compilarlo con Visual Studio.
- Node de desarrollo: `.nvmrc` dice `22` y `engines` pide `>=22.12.0`. **En el PC de la autora está instalado Node 22.13.1** (en `C:\Program Files\nodejs`, sin gestor de versiones). En CI, `setup-node` instala el último 22 (22.23.5 hoy).

**Explicación para la autora (Node-API y ABI):** un módulo nativo es una DLL (`.node`) escrita en C/C++. Los módulos "clásicos" se enlazan con las tripas internas de una versión concreta de Node (su ABI). Electron trae su propio Node con otro ABI, así que hay que recompilarlos para Electron. **Node-API** (N-API) es una interfaz estable: un binario compilado para Node-API versión *N* funciona en **cualquier** Node o Electron que soporte esa versión *N* o una mayor, sin recompilar.

---

## Pruebas realizadas (2026-12-04)

Proyecto de prueba con `electron@45.6.1`, `electron-builder@26.18.0`, `better-sqlite3@13.2.0` y `drizzle-orm@0.45.4`. Script en el proceso principal que abre una BD en `WAL`, crea una tabla, inserta JSON, lee con `json_extract` y consulta con Drizzle; y lo mismo con `node:sqlite`.

| # | Prueba | Resultado |
|---|---|---|
| 1 | Versiones dentro de Electron 45.6.1 | Node **24.23.0**, Chromium 156.0.8078.129, ABI 150, **Node-API 10**, SQLite de `node:sqlite` **3.54.1** |
| 2 | Contenido del paquete `better-sqlite3@13.2.0` | Sin script `install`. Trae **binarios precompilados dentro del paquete** (`prebuilds/win32-x64.node` y otras 7 plataformas) compilados con `NAPI_VERSION=10`. Ya no usa `prebuild-install` (no descarga nada al instalar). |
| 3 | `better-sqlite3` 13.2.0 en el proceso principal de Electron 45 (`electron .`), **sin recompilar** | **Funciona**: SQLite 3.54.1, WAL y `json_extract` correctos |
| 4 | Drizzle 0.45.4 (`drizzle-orm/better-sqlite3`) sobre esa conexión | **Funciona** |
| 5 | `npx electron-builder install-app-deps` (lo que hace hoy el `postinstall`) | **Falla**: `@electron/rebuild` ve el `binding.gyp` de `better-sqlite3`, lanza `node-gyp` y este aborta con `Could not find any Visual Studio installation to use`. En una máquina con Visual Studio (como `windows-latest` en CI) no fallaría y no compilaría nada (el `binding.gyp` declara el objetivo vacío cuando existe el binario precompilado), así que **el problema solo aparecería en el PC de la autora**. |
| 6 | App empaquetada con `electron-builder --dir` y `npmRebuild: false` | **Funciona**. electron-builder saca solo los `.node` a `app.asar.unpacked/node_modules/better-sqlite3/prebuilds/` (las 8 plataformas, ~17 MB). |
| 7 | La misma app empaquetada con los *fuses* de la ADR 0010 (`runAsNode` off, `onlyLoadAppFromAsar` on, validación de integridad del asar on, `grantFileProtocolExtraPrivileges` off…) | **Funciona** |
| 8 | `node:sqlite` dentro de Electron 45 (dev y empaquetada) | **Funciona**, SQLite 3.54.1, **sin `ExperimentalWarning`** (en Node 24.15 pasó a *release candidate*, estabilidad 1.2) |
| 9 | `better-sqlite3` 13.2.0 con el **Node 22.13.1** de la autora (lo que usará Vitest para los tests de repositorios) | **Se cae el proceso** (*segmentation fault*, código 139) al hacer `new Database(...)`. Node 22.13.1 solo soporta Node-API 9; la 10 llegó en **Node 22.14.0** (matriz oficial de Node-API). El `engines` del paquete (`node >=22`) no lo avisa. |
| 10 | `node:sqlite` con Node 22.13.1 | Funciona, pero emite `ExperimentalWarning`. |
| 11 | `ELECTRON_RUN_AS_NODE=1 electron -e "require('better-sqlite3')…"` (Node de Electron sin ventana) | Funciona: sirve como prueba rápida en CI (D3). |

Comprobado también en npm (2026-12-04): Drizzle **0.45.4** (la estable, `latest`) **no tiene** driver para `node:sqlite`. El driver `drizzle-orm/node-sqlite` solo existe en la rama 1.0, que está en *release candidate* (`1.0.0-rc.6`).

---

## Opciones consideradas

| | **A. `better-sqlite3` 13 + Drizzle 0.45 (estable), sin recompilar** | B. `node:sqlite` + Drizzle 1.0 RC | C. `node:sqlite` sin ORM (capa propia) | D. Seguir con `install-app-deps` e instalar Visual Studio Build Tools |
|---|---|---|---|---|
| Funciona hoy en Electron 45 | **Sí (probado)** | `node:sqlite` sí (probado); Drizzle 1.0 RC no probado | Sí (probado) | Sí |
| Módulo nativo | Sí, pero Node-API con binario incluido: **no se compila ni se descarga** | No | No | Sí, y además obliga a tener el compilador de C++ |
| Madurez | `better-sqlite3`: 17,2 M descargas/semana, años en producción. Drizzle 0.45: estable | `node:sqlite`: *release candidate* en Node 24. Drizzle 1.0: *release candidate* | `node:sqlite`, RC | Igual que A |
| API | Muy completa: `db.transaction(fn)`, `backup`, funciones de usuario, `pluck`… | Más básica (transacciones con `BEGIN`/`COMMIT` a mano; Drizzle lo oculta) | Hay que escribir la capa de consultas y migraciones a mano | Igual que A |
| Popularidad/empleabilidad | SQL + ORM tipado (Drizzle, 50 M/semana) | Igual (Drizzle) | Menor (sin ORM) | Igual que A |
| Coste para la autora | Ninguno | Depender de una versión RC del ORM | Más código propio | Instalar varios GB de Visual Studio para compilar… nada (el objetivo está vacío) |

**Elegida: A.** Encaja mejor **y** es la más popular. `node:sqlite` queda como **sustituto natural** cuando Drizzle 1.0 sea estable y `node:sqlite` llegue a estabilidad 2: el cambio afectaría solo al fichero que crea la conexión (`src/main/db/client.ts`), porque el esquema y las consultas usan `drizzle-orm/sqlite-core` igual con los dos drivers.

---

## Decisión

### D1. Paquetes (tarea de `back`)

- `dependencies`: `better-sqlite3@^13.2.0`, `drizzle-orm@^0.45.4`.
- `devDependencies`: `drizzle-kit@^0.31.11` (genera las migraciones SQL) y `@types/better-sqlite3@^9.6.0`. Ojo: estos tipos van por detrás de la versión 13 (por ejemplo, no traen `db.explain()`); no afecta al uso normal ni a Drizzle.
- `better-sqlite3` va en `dependencies` para que electron-vite lo deje **externo** en `main` (no se puede empaquetar un `.node` con Vite) y electron-builder lo incluya. Solo se importa desde `src/main/db/`; nunca desde el renderer, el preload ni `src/shared`.

### D2. Sin recompilación de módulos nativos

- `package.json`: el `postinstall` pasa de `install-electron && electron-builder install-app-deps` a **`install-electron`**.
- `package.json`: **`"allowScripts": { "better-sqlite3": false }`** (lo escribe `npm install-scripts deny better-sqlite3`). Añadido en la implementación (2026-12-05): con npm 11, `npm ci` lanzaba por su cuenta el `node-gyp rebuild` implícito de `better-sqlite3`, porque el paquete trae `binding.gyp`. En un PC sin Visual Studio, `npm ci` fallaría. Con esta línea npm no ejecuta ese script y se usa el binario precompilado; `check:native` (D3) comprueba que carga. Si se actualiza `better-sqlite3`, hay que revisar que el paquete siga sin necesitar su script de instalación.
- `electron-builder.yml`: se mantiene `npmRebuild: false` y se cambia su comentario: "No se recompilan módulos nativos: `better-sqlite3` 13 usa Node-API y trae el binario de Windows x64 (ADR 0009)".
- **Regla para el futuro:** solo se aceptan módulos nativos que sean **Node-API con binario precompilado para `win32-x64`** (por ejemplo, los de `napi-rs`). Si alguno no lo fuera, hace falta una ADR que vuelva a introducir la recompilación.

### D3. Prueba de humo del módulo nativo en CI

`back` añade `scripts/check-native.mjs`, que lanza el binario de Electron del proyecto como Node (`ELECTRON_RUN_AS_NODE=1`) y abre una BD en memoria con `better-sqlite3`. Se escribe en Node (y no como variable de entorno en el script de npm) para que funcione igual en PowerShell, `cmd` y CI:

```js
// scripts/check-native.mjs — falla si better-sqlite3 no carga con el Node de Electron
import { spawnSync } from 'node:child_process'
import electronPath from 'electron' // desde Node, `electron` exporta la ruta del ejecutable

const code = "const D=require('better-sqlite3');const db=new D(':memory:');" +
  "console.log('better-sqlite3 OK, SQLite', db.prepare('select sqlite_version() v').get().v)"
const result = spawnSync(electronPath, ['-e', code], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit'
})
process.exit(result.status ?? 1)
```

- Script de npm `check:native` (`node scripts/check-native.mjs`) y un paso en `ci.yml` después de los tests.
- El *fuse* `runAsNode` desactivado (ADR 0010) solo afecta a la app **empaquetada**; el Electron de `node_modules` sigue admitiendo `ELECTRON_RUN_AS_NODE`.

### D4. Node 24 LTS en desarrollo y en CI (decisión de la autora, recomendada)

- Motivo 1: con Node **< 22.14** los tests de repositorios (Vitest en Node, con `better-sqlite3`) **tiran el proceso** (prueba 9).
- Motivo 2: `jsdom` 31 (ADR 0011) exige `^22.22.2 || ^24.15.0` y **no arranca** con 22.13.1 (comprobado).
- Motivo 3: Electron 45 trae **Node 24.23**. Usar Node 24 en desarrollo hace que Vitest ejecute el código de `main` con el mismo Node (misma versión de `node:sqlite`, de Node-API y de las APIs).
- Cambios: `.nvmrc` → `24`; `engines.node` → `>=24.15.0`; README ("Node 24 LTS"); comentario de `ci.yml`. `@types/node` ya está en `^24`.
- **Acción de la autora** (PowerShell, una vez): instalar Node 24 LTS (24.23.0) con el instalador oficial (sustituye a 22.13.1) o con un gestor de versiones (`fnm`, `nvm-windows`), y después en `B:\dev\sona`: `Remove-Item -Recurse -Force node_modules; npm ci`.
- Alternativa mínima si prefiere seguir en Node 22: actualizar a **22.22.2 o posterior** y poner `engines.node` a `^22.22.2 || >=24.15.0`.

### D5. Base de datos (para `back`; el esquema es el de la ADR 0002)

- Fichero: `app.getPath('userData')/sona.db`.
  > **Actualización (2026-12-25, SONA-57).** `userData` es `%APPDATA%\Sona` en la app empaquetada y `%APPDATA%\Sona (desarrollo)` sin empaquetar (`npm run dev` y `npm run preview`). Lo fija `configureUserData` (`src/main/userData.ts`) antes del bloqueo de instancia única y de abrir la BD, para que las migraciones a medias no toquen la librería real.
- Al abrir: `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`, `synchronous = NORMAL`.
- Conexión única en `main`, creada en `src/main/db/client.ts` (único fichero que conoce el driver). Repositorios en `src/main/db/repositories/`.
- Migraciones: `drizzle-kit generate` → SQL versionado en el repo; se aplican al arrancar con el *migrator* de Drizzle **antes** de registrar los handlers IPC. `back` decide cómo se copian a `out/` y lo comprueba con `npm run build:unpack` (los `fs` de Electron leen dentro de `app.asar`).
  > **Actualización (2026-12-05, ADR 0013 D2–D3).** Ya no se usa `migrate()` de Drizzle: abrir la BD (`openDatabase`) **no** migra. Las migraciones las aplica el migrador propio (`src/main/db/migrator.ts`) desde el arranque (`src/main/db/startup.ts`), con las claves foráneas desactivadas fuera de la transacción y `foreign_key_check` antes de confirmar, y con una copia de seguridad validada antes si la BD ya tenía migraciones aplicadas. Usa el mismo *journal* y la misma tabla `__drizzle_migrations` que Drizzle 0.45. drizzle-kit se sigue usando para **generar** las migraciones.
- Tests de repositorios: `new Database(':memory:')` + migraciones (con `migrateToLatest` del migrador propio), en el proyecto `node` de Vitest (ADR 0011).

### D6. Tamaño del instalador (opcional, baja prioridad)

electron-builder incluye las 8 plataformas de `prebuilds/` (~17 MB) y el código fuente de SQLite (`deps/`, ~10 MB). Se pueden excluir en `electron-builder.yml` (`files`) con `!node_modules/better-sqlite3/{deps,src}/**` y `!node_modules/better-sqlite3/prebuilds/{darwin,linux,linuxmusl}-*.node` (y `win32-arm64.node`). Ahorra unos 25 MB. `back` lo comprueba con `build:unpack` y `check:native` antes de dejarlo.

---

## Consecuencias

**Positivas**
- Desaparece el punto más frágil de la D7: no hay que compilar nada ni tener Visual Studio, y el mismo binario sirve en Node (tests) y en Electron (app).
- Se mantiene el stack aceptado (`better-sqlite3` + Drizzle estable).
- Se evita una trampa: el `postinstall` actual habría funcionado en CI (que tiene Visual Studio) y fallado en el PC de la autora.
- Node 24 iguala el entorno de desarrollo con el Node de Electron.

**Negativas / costes**
- La autora tiene que actualizar Node en su PC (D4).
- Los tipos `@types/better-sqlite3` van por detrás de la versión 13.
- Si en el futuro hiciera falta un módulo nativo que no sea Node-API, habrá que volver a la recompilación (con Visual Studio Build Tools).

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Una versión de `better-sqlite3` sube la versión de Node-API por encima de la que trae Electron | `check:native` en CI lo detecta en el PR de Dependabot. |
| Alguien vuelve a usar Node < 22.14 (o < 24.15 con la D4) | `engines` + `.nvmrc`; el fallo de los tests es inmediato. Opcional: `engine-strict=true` en `.npmrc`. |
| `node:sqlite` o Drizzle 1.0 cambian antes de ser estables | No se usan todavía; se revisará al salir Drizzle 1.0 estable. |

---

## Respuestas de la autora (2026-12-05)

La autora aceptó todas las recomendaciones.


1. ¿Instalas **Node 24 LTS** en tu PC y pasamos el proyecto y la CI a Node 24 (D4)? Respuesta: **sí**. Alternativa: Node 22.22.2 o posterior.
2. ¿Aceptas quitar `electron-builder install-app-deps` del `postinstall` en lugar de instalar Visual Studio Build Tools (D2)? Respuesta: **sí**.
3. ¿Recortamos los binarios de otras plataformas del instalador (D6, unos 25 MB menos)? Respuesta: **sí, pero cuando haya instalador real**; no corre prisa.
4. (Surgida en la implementación, 2026-12-05.) ¿Aceptas `allowScripts` con `better-sqlite3: false` para que `npm ci` no ejecute `node-gyp` (D2)? Respuesta: **sí**.

---

## Fuentes (consultadas el 2026-12-04)

- `better-sqlite3`, notas de versión 13.0.0–13.2.0 (Node-API, binarios dentro del paquete, sin `prebuild-install`): https://github.com/WiseLibs/better-sqlite3/releases
- Node.js, matriz de versiones de Node-API (la 10 desde v22.14.0 y v23.6.0): https://nodejs.org/api/n-api.html
- Node.js 24, `node:sqlite` (estabilidad 1.2, *release candidate* desde v24.15.0): https://nodejs.org/docs/latest-v24.x/api/sqlite.html
- electron-vite, gestión de dependencias: https://electron-vite.org/guide/dependency-handling
- Drizzle: `npm view drizzle-orm dist-tags` (latest 0.45.4; `node-sqlite` solo en 1.0 RC) y exports de `drizzle-orm@beta`.
- Versiones de Node publicadas: https://nodejs.org/dist/index.json
- Resto de versiones y descargas: `npm view` y `api.npmjs.org` (better-sqlite3, drizzle-orm, drizzle-kit, @types/better-sqlite3, jsdom, vitest, electron-builder).
