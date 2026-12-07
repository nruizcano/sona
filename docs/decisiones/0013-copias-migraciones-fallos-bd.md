# 0013 — Base de datos: copia de seguridad antes de migrar, migraciones seguras con claves foráneas y qué ve la usuaria si la BD no abre
Estado: aceptada
Fecha: 2026-12-05 (propuesta y aceptación), 2026-12-05 (actualización: precisiones de la implementación de `back`), 2026-12-05 (actualización: FK tras el `COMMIT` y BD que falta, corregidos en el commit 073c26a), 2026-12-06 (actualización: decisión de la autora sobre las copias al empezar con una BD vacía, implementada en el commit e78aac8)

> **Ampliada por la ADR 0017** (SONA-41, aceptada el 2026-12-07): copias periódicas en `backups/periodic/`, restaurar desde Ajustes y cambios en D1, D3 y D5.
> Documento del agente `arquitecto`. Resuelve los tres pendientes que dejó `back` en SONA-10 (PR #14, ya fusionado en `develop`). **Precisa** la ADR 0009 (D5: "se aplican al arrancar con el *migrator* de Drizzle") sin cambiar el stack: SQLite + `better-sqlite3` 13 + Drizzle 0.45 + drizzle-kit 0.31. Los textos de los diálogos siguen la ADR 0012 (D5 y D6: catálogo de `main`, `es` y `en-GB`).
> **Probado de verdad el 2026-12-05** en el PC de la autora (Windows 11, Node 24.23.0, `better-sqlite3` 13.2.0, `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11, SQLite 3.54.1), en una carpeta temporal **fuera del repo**, con migraciones generadas por el drizzle-kit real. Resultados en "Pruebas realizadas".

---

## Contexto

Estado tras SONA-10 (`src/main/db/client.ts`, `startup.ts`, `index.ts`):

- La BD es `userData/sona.db` (WAL, `foreign_keys = ON`, `busy_timeout = 5000`, `synchronous = NORMAL`). Se abre **antes de `app.whenReady()`** porque el idioma (`ui.locale`) se lee de la tabla `settings` (ADR 0012 D3).
- drizzle-kit genera las migraciones en `src/main/db/migrations/` y el plugin `sona:db-migrations` de `electron.vite.config.ts` las copia a `out/main/migrations`. `openDatabase` llama a `migrate()` de `drizzle-orm/better-sqlite3/migrator`.
- Si la BD no abre, `startStorage` devuelve `database: null`, ajustes en memoria (de `settings.json` si existe), registra el error en la consola y **la app arranca igual sin avisar**. Empaquetada no hay consola: el fallo es invisible y cualquier pantalla que necesite datos fallará sin explicación.
- El esquema (ADR 0002 D1) tiene claves foráneas con `ON DELETE CASCADE` (`arrangements → songs`, `midi_takes → arrangements`, `song_field_values → songs`) y `ON DELETE SET NULL` (`ai_usage.song_id → songs`, `song_field_values.ai_usage_id → ai_usage`).

Lo que hace hoy el migrador de Drizzle 0.45.4 (leído en `node_modules/drizzle-orm/sqlite-core/dialect.js`, `SQLiteSyncDialect.migrate`):

1. Crea `__drizzle_migrations (id, hash, created_at)` si no existe.
2. Lee **solo la última fila** (`ORDER BY created_at DESC LIMIT 1`).
3. `BEGIN`; aplica cada migración del *journal* cuyo `when` (`folderMillis`) sea **mayor** que ese `created_at`, separando por `--> statement-breakpoint`; inserta `(hash, created_at)`; `COMMIT` (o `ROLLBACK` y relanza).
4. No compara *hashes* ni detecta migraciones desconocidas: si la BD tiene una migración **posterior** a todas las de la app (BD de una versión más nueva), no hace nada y **no da error**.

Y lo que genera drizzle-kit 0.31.11 cuando un cambio de columna obliga a reconstruir la tabla en SQLite (`SQLiteRecreateTableConvertor` en `drizzle-kit/bin.cjs`): `PRAGMA foreign_keys=OFF` → `CREATE TABLE __new_x` → `INSERT … SELECT` → `DROP TABLE x` → `ALTER TABLE __new_x RENAME TO x` → `PRAGMA foreign_keys=ON`. Pero SQLite **ignora `PRAGMA foreign_keys` dentro de una transacción**, y el migrador lo ejecuta todo dentro de `BEGIN`. Con las claves foráneas activas, `DROP TABLE x` hace un `DELETE FROM x` implícito que **dispara los `ON DELETE CASCADE` y `SET NULL` de las tablas hijas**.

En Drizzle 1.0 (`1.0.0-rc.6`, la ADR 0009 lo deja para el futuro) el migrador cambia (la tabla gana las columnas `name` y `applied_at` y empareja por *hash*), pero **sigue aplicando todo en una transacción** (`runner.atomically`): el problema no desaparece al actualizar.

**Explicación para la autora.** *Migración*: un fichero SQL que pasa la BD de la versión N a la N+1 del esquema. *Claves foráneas* (FK): la regla "un arreglo pertenece a una canción que existe"; con `ON DELETE CASCADE`, al borrar la canción se borran sus arreglos. SQLite no sabe cambiar ciertas cosas de una columna (por ejemplo, su valor por defecto o `NOT NULL`), así que la "cambia" creando una tabla nueva, copiando las filas, **borrando la vieja** y renombrando la nueva. Ese "borrar la vieja", con las FK activas, es lo que se lleva por delante a las hijas. El procedimiento oficial de SQLite ("12 pasos") empieza por desactivar las FK **antes** de abrir la transacción, y comprueba con `PRAGMA foreign_key_check` que todo cuadra antes de confirmar.

---

## Pruebas realizadas (2026-12-05)

Esquema de prueba con la misma forma que el de Sona: `songs`, `arrangements → songs` (CASCADE), `takes → arrangements` (CASCADE) y `field_values → songs` (SET NULL). Migración 0000 generada con drizzle-kit; migración 0001 generada **también con drizzle-kit** tras añadir `.default('')` a `songs.title` (sale una reconstrucción de `songs` idéntica a la descrita arriba). Datos: 2 canciones, 2 arreglos, 2 tomas, 2 valores.

| # | Prueba | Resultado |
|---|---|---|
| 1 | `PRAGMA foreign_keys=OFF` dentro de `BEGIN` | **Sin efecto**: sigue valiendo 1. |
| 2 | `migrate()` de Drizzle 0.45.4 con `foreign_keys = ON` (como `client.ts` hoy) | **Pérdida silenciosa de datos**: canciones 2 → 2, **arreglos 2 → 0, tomas 2 → 0**, valores con canción 2 → 0. Sin error ni aviso. |
| 3 | `foreign_keys = OFF` **antes** de `migrate()` de Drizzle, `foreign_key_check` después, `ON` al final | Datos intactos (2/2/2/2), sin violaciones. Pero la comprobación llega **después** del `COMMIT`: si hubiera violaciones ya no se puede deshacer. |
| 4 | Migrador propio (D2): `foreign_keys = OFF` fuera de la transacción, `BEGIN IMMEDIATE`, sentencias, `foreign_key_check`, `COMMIT`, `ON` | Datos intactos (2/2/2/2); 1 migración aplicada. Las líneas `PRAGMA` que mete drizzle-kit quedan inofensivas. |
| 5 | Tras el migrador propio, `migrate()` de Drizzle sobre la misma BD | Reconoce lo aplicado (misma tabla `__drizzle_migrations`, 2 filas) y no repite nada: **son intercambiables**. |
| 6 | Migrador propio con una fila hija huérfana en la BD | `foreign_key_check` la detecta, `ROLLBACK`, error; la BD se queda con 1 migración (sin cambios). |
| 7 | BD con una fila en `__drizzle_migrations` posterior a todas las de la app ("versión más nueva") y `migrate()` de Drizzle | **No da error** y no hace nada. Hay que detectarlo aparte (D2). |
| 8 | `VACUUM INTO` de una BD WAL de 8,9 MB (150 documentos JSON de 100 compases) | **52 ms**, copia de 8,9 MB, `journal_mode = delete`, `quick_check = ok`, 150 filas. |
| 9 | `VACUUM INTO` a un fichero que ya existe / dentro de una transacción | `SQLITE_ERROR` ("output file already exists") / `SQLITE_ERROR`. |
| 10 | `db.backup()` de `better-sqlite3` | Devuelve una **`Promise`** (asíncrona); 58 ms, 8,9 MB. |
| 11 | `PRAGMA quick_check` de esa BD | `ok`, ~1 ms (en caché). |
| 12 | `fs.statfsSync(userData)` en Node 24 | Funciona (espacio libre del disco). |
| 13 | Fichero que no es SQLite | `new Database()` **no falla**; falla la primera sentencia (`PRAGMA journal_mode`) con `SQLITE_NOTADB`. |
| 14 | BD con un bloqueo exclusivo de otra conexión | `SQLITE_BUSY` ("database is locked") al agotar el `busy_timeout`. |
| 15 | `drizzle-kit check` | Funciona ("Everything's fine"): comprueba que las migraciones y los *snapshots* son coherentes. |

**No probado:** la app empaquetada ni los diálogos nativos (no se abrieron ventanas); un fichero SQLite corrupto "a medias" (`SQLITE_CORRUPT`), cuyo código está documentado por SQLite; el disco lleno real (`SQLITE_FULL`/`ENOSPC`).

---

## Opciones consideradas

### 1. Cómo hacer la copia de seguridad antes de migrar

| | **A. `VACUUM INTO`** | B. `db.backup()` de better-sqlite3 (API *online backup* de SQLite) | C. Copiar el fichero (`fs.copyFileSync`) tras `wal_checkpoint(TRUNCATE)` |
|---|---|---|---|
| Consistencia | Instantánea transaccional de la BD (incluye lo que está en el WAL) | Instantánea, copia página a página | Solo si el *checkpoint* vacía el WAL y nadie más escribe; si no, la copia puede quedar a medias |
| Síncrono | **Sí** (una sentencia) | **No** (`Promise`, prueba 10) | Sí |
| Encaje con el arranque | Directo: el arranque es síncrono antes de `ready` (ADR 0012 D3) | Obliga a hacer asíncrono el arranque y a reordenar el `--lang`, que debe fijarse antes de `ready` | Directo |
| Tamaño | **Compacta** (sin páginas libres) | Igual que el original | Igual que el original |
| Velocidad | 52 ms por 9 MB (prueba 8) | 58 ms (prueba 10) | La más rápida |
| Riesgos | Falla si el destino existe o dentro de una transacción (prueba 9): se controla con un nombre único y fuera de transacción | Ninguno técnico | Copia corrupta si el WAL no se vació (fácil de equivocarse) |
| Popularidad | SQL estándar de SQLite (≥ 3.27), lo recomienda SQLite para copias | API documentada de better-sqlite3 | Habitual pero frágil con WAL |

**Elegida: A.** Es la más sencilla y segura en un arranque síncrono, y deja copias más pequeñas.

### 2. Migraciones que reconstruyen tablas con claves foráneas

| | A. Revisión manual en cada PR | B. Migraciones de reconstrucción escritas a mano (`drizzle-kit generate --custom`) con los 12 pasos | C. `foreign_keys = OFF` antes de `migrate()` de Drizzle y `foreign_key_check` después | **D. Migrador propio fino** que reutiliza `readMigrationFiles` y la tabla de Drizzle | E. Otro motor (Umzug, migraciones de Knex) | F. Quitar `ON DELETE CASCADE` y borrar en cascada en código |
|---|---|---|---|---|---|---|
| ¿Evita la pérdida? | Solo si alguien se acuerda | **No por sí sola**: el SQL escrito a mano también corre dentro de la transacción de Drizzle, así que su `PRAGMA OFF` tampoco funciona. Habría que copiar las hijas a tablas temporales y restaurarlas (frágil) | Sí (prueba 3) | **Sí** (prueba 4) | Depende de cómo se configure; el problema de fondo es el mismo | Sí, pero cambia la ADR 0002 |
| ¿Detecta violaciones antes de confirmar? | No | — | **No**: la comprobación llega después del `COMMIT` | **Sí** (prueba 6) | — | — |
| Código propio | 0 | Mucho SQL a mano por cada cambio | 3 líneas | ~60 líneas + tests | Sustituye drizzle-kit `generate` | Lógica de borrado repartida |
| Sirve también para el punto 1 y el 3 | No | No | No: hay que calcular aparte "hay pendientes" y "BD más nueva" | **Sí**: calcula pendientes, detecta BD más nueva (prueba 7) | — | No |
| Compatibilidad | Total | Total | Total | Misma tabla y mismo formato que Drizzle 0.45 (prueba 5) | Rompe el flujo de drizzle-kit | — |
| Popularidad/empleabilidad | — | SQL de SQLite | Drizzle estándar | Drizzle + SQL estándar de SQLite: es el procedimiento oficial, solo que en el migrador | Umzug es popular, pero duplicar herramientas no aporta | — |

**Elegida: D**, más un **test de conservación de datos** en CI y `drizzle-kit check`. Es la única opción que arregla la causa para **todas** las migraciones generadas (sin depender de la memoria de nadie), confirma o deshace de forma atómica, y además da lo que necesitan los puntos 1 y 3. El coste es mantener ~60 líneas que imitan el formato de la tabla de Drizzle; el test de la prueba 5 avisa si Drizzle lo cambia. **C** queda como alternativa mínima si la autora prefiere no tener migrador propio (ver preguntas).

### 3. Qué ve la usuaria si la BD no abre

| | A. Hoy: arrancar sin avisar | **B. Diálogo nativo de `main` antes de crear la ventana** | C. Pantalla de error en React |
|---|---|---|---|
| La usuaria se entera | No | Sí | Sí |
| Funciona aunque falle el renderer | — | **Sí** | No |
| Trabajo | 0 | `back`: catálogo de `main` + un bucle de diálogo | `front` + `back` + canales IPC nuevos |
| Aspecto | — | El de Windows (sobrio) | El de Sona |
| Riesgo | Pantallas que fallan sin explicación; puede creer que guarda | Bajo | Más piezas que pueden fallar justo cuando algo va mal |

**Elegida: B.** Es lo que prevé la ADR 0012 D6 para `showMessageBox`, no necesita IPC ni trabajo de `front`, y funciona aunque el problema sea grave.

Sobre el **modo degradado navegable** ("abrir la app sin base de datos"): casi todo (librería, ficha, editor, tomas, IA) depende de la BD. Abrir una app que parece normal pero no guarda invita a perder trabajo. Se recomienda **no** ofrecerlo (ver D6 y preguntas).

---

## Decisión

### D1. Copia de seguridad antes de migrar (`back`, `src/main/db/backup.ts`)

**Cuándo.** Solo si hay **migraciones pendientes** (D2) **y** la BD ya tiene alguna aplicada (una BD recién creada no tiene nada que guardar). También antes de cada migración del **documento** JSON (ADR 0002): quien suba `CURRENT_SCHEMA_VERSION` del `ScoreDocument` añade una migración SQL vacía con `drizzle-kit generate --custom` (comentario `-- ScoreDocument schemaVersion N`), y así esa versión de la app también hace copia.

**Cómo.** Con la BD abierta, antes de la transacción de migración:

1. **Espacio libre** con `fs.statfsSync(userDataDir)` (`bavail × bsize`). Se exige `2 × tamaño de sona.db (+ -wal) + 50 MB` (la copia y la reconstrucción de tablas, que también ocupa). Si no hay → fallo `disk-full` (D5) **sin tocar nada**.
2. **`PRAGMA quick_check`**. Si no devuelve `ok` → fallo `corrupt` (D5): no se copia una BD dañada encima de las buenas ni se migra.
3. **`VACUUM INTO`** a `userData/backups/<nombre>.partial` (ruta escapada como literal SQL: comillas simples dobladas).
4. **Validar** la copia: abrirla en solo lectura, `quick_check = ok` y el mismo número de filas en `__drizzle_migrations`. Cerrarla.
5. **Renombrar** `.partial` → `.db` (atómico en el mismo disco). Un `.partial` que quede de un cierre a medias se borra en el siguiente arranque.

**Dónde y con qué nombre.** `userData/backups/` (`%APPDATA%\Sona\backups`, fuera de OneDrive y de Documentos). Nombre: `sona-<AAAAMMDD-HHmmss UTC>-v<versión de la app que la hizo>-<tag de la última migración aplicada>.db`, por ejemplo `sona-20261205-213000-v0.3.0-0002_add_audio_takes.db`. La fecha y el *tag* salen del nombre para listar sin abrir cada fichero.

**Cuántas.** Se conservan las **3 más recientes** (`BACKUPS_TO_KEEP = 3`). Las antiguas se borran **solo después** de que la migración haya terminado bien; si la migración falla, no se borra ninguna. Solo se tocan ficheros que cumplan el patrón del nombre y estén **directamente** en `backups/`: nunca `damaged/` ni `previous/` (ver "Copias de la BD anterior" abajo).

**Copias de la BD anterior** (decisión de la autora, 2026-12-06). Al empezar con una BD vacía (`startEmpty`, D3 y D5), antes de crearla se **apartan** las copias de `backups/` a `backups/previous/` (`moveBackupsToPrevious`), para que la rotación de la BD nueva nunca las borre. Las de `previous/` no se rotan, **nunca se borran** automáticamente y no salen en "Restaurar copia…".

**Si la copia falla** (error de `VACUUM INTO`, validación o renombrado): **no se migra**. Se borra el `.partial` y se informa con el fallo `backup-failed` (o `disk-full` si el error es `SQLITE_FULL`/`ENOSPC`). No existe "migrar sin copia".

**Si la migración falla:** la transacción se deshace (D2) y la BD queda **exactamente como estaba** (SQLite lo garantiza aunque se corte la luz: lo deshace al abrir). **No hace falta restaurar**, y restaurar no ayudaría: la app volvería a intentar la misma migración. La copia recién hecha se conserva. Fallo `migration-failed` (D5).

**Espacio en disco.** Cada copia ocupa lo mismo que la BD compactada. Las grabaciones de audio de la F2 están **fuera** de la BD (ADR 0007), así que no se copian. Orden de magnitud con las cifras de la ADR 0002: uso inicial < 20 MB → < 60 MB con 3 copias; uso intenso (50 arreglos y 200 tomas) ≈ 125 MB → ≈ 375 MB. Las copias se quedan al desinstalar (como el resto de `userData`).

**Restaurar una copia** (lo usa D5 cuando la BD está dañada):
1. Sin conexión abierta, mover `sona.db`, `sona.db-wal` y `sona.db-shm` (los tres juntos: el WAL pertenece a esa BD) a `userData/backups/damaged/sona-<fecha>.db(-wal|-shm)`. **Nunca se borran automáticamente.**
2. Copiar la copia elegida a `sona.db.restoring` y renombrarla a `sona.db`.
3. Volver a abrir con el arranque normal. Si la copia es de un esquema anterior, se migra; en ese caso **no** se hace otra copia (lo que se migra ya es una copia) y no se rota ninguna, para no perder copias buenas.

### D2. Migrador propio (`back`, `src/main/db/migrator.ts`) y reglas de las migraciones

Sustituye a `migrate()` de Drizzle en `client.ts`. Reutiliza `readMigrationFiles` de `drizzle-orm/migrator` (mismo *journal*, mismos *hashes*) y la **misma tabla** `__drizzle_migrations (id, hash, created_at)`, con las mismas reglas de "pendiente" que Drizzle 0.45 (prueba 5: son intercambiables).

```ts
// src/main/db/migrator.ts — interfaz que deben seguir back y los tests
export interface MigrationState {
  /** created_at de la última migración aplicada, o null si la BD es nueva. */
  lastAppliedMillis: number | null
  /** Migraciones del journal posteriores a la última aplicada, en orden. */
  pending: MigrationMeta[]          // MigrationMeta: el tipo de drizzle-orm/migrator
  /** La BD tiene una migración posterior a todas las de la app (versión más nueva). */
  newerThanApp: boolean
  /** tag de la última aplicada (del journal), para nombrar las copias. */
  lastAppliedTag: string | null
}
export function readMigrationState(sqlite: RawSqlite, migrationsFolder: string): MigrationState
/** Aplica `pending` como el procedimiento de 12 pasos de SQLite. Lanza MigrationError. */
export function applyMigrations(sqlite: RawSqlite, pending: MigrationMeta[]): void
```

`applyMigrations`:
1. `PRAGMA foreign_keys = OFF` (**fuera** de la transacción).
2. `BEGIN IMMEDIATE` (pide el bloqueo de escritura desde el principio: si otro programa escribe, `SQLITE_BUSY` antes de empezar).
3. Para cada migración: cada sentencia (troceadas por `--> statement-breakpoint`, se saltan las vacías) e `INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)`.
4. `PRAGMA foreign_key_check`. Si devuelve filas → error `FOREIGN_KEY_CHECK` (con tabla y FK, sin datos).
5. `COMMIT`; ante cualquier error, `ROLLBACK` y relanzar.
6. `PRAGMA foreign_keys = ON` en un `finally`, y comprobar que vale 1. Si esto falla **después de un `COMMIT` correcto**, la BD ya está migrada: no es un `MigrationError` sino `ForeignKeysNotRestoredError`, y el arranque reabre la conexión (ver "Precisiones de la implementación", D2 y D3).

`readMigrationState` crea la tabla si no existe (como Drizzle) y considera **más nueva** una BD cuyo `max(created_at)` sea mayor que el `when` de la última entrada del *journal* de la app.

`RawSqlite` es una interfaz mínima definida en `client.ts` (`exec(sql)` y `prepare(sql).get/all/run`), que cumplen `better-sqlite3` y `node:sqlite`: así `client.ts` sigue siendo el **único** fichero que importa el driver (ADR 0009) y `migrator.ts`/`backup.ts` no cambian si algún día se pasa a `node:sqlite`. Los `PRAGMA` se ejecutan con `prepare('PRAGMA …').get()/all()`.

**Reglas para quien escriba migraciones** (se añaden a `src/main/db/migrations/README.md`):
- Se generan con `npm run db:generate` (drizzle-kit). Las líneas `PRAGMA foreign_keys` que mete drizzle-kit **se dejan como están**: dentro de la transacción no hacen nada y el migrador ya desactiva las FK.
- **Nunca** se edita una migración ya fusionada en `develop`: se crea otra. (Drizzle 0.45 no compara *hashes*; el cambio no se aplicaría en las BD existentes.)
- Las migraciones de datos o de reconstrucción escritas a mano van en ficheros `--custom` y siguen los pasos 4–10 del procedimiento de SQLite; los pasos 1–3 y 11–12 (FK, transacción, comprobación) los pone el migrador.
- Si un cambio **debe** borrar o modificar filas (por ejemplo, eliminar una columna), se declara en la lista `EXPECTED_DATA_CHANGES` del test (abajo) con su motivo.

**Tests y CI:**
- `src/main/db/migrator.test.ts`: reproduce las pruebas 2, 4, 5, 6 y 7 con migraciones de ejemplo en `src/main/db/__fixtures__/fk-rebuild/` (generadas con drizzle-kit, como en este experimento): con el migrador propio no se pierde ninguna fila; con una huérfana se deshace; la BD "más nueva" se detecta; después de él, `migrate()` de Drizzle no hace nada (avisa si Drizzle cambia el formato de su tabla al actualizar).
- `src/main/db/migrations.test.ts` (**conservación de datos con las migraciones reales**): crea una BD en el estado de `0000_init`, inserta al menos una fila en **cada** tabla con todas las FK rellenas (`seedV0`), aplica las migraciones siguientes **de una en una** y, después de cada una, comprueba: el número de filas de cada tabla que existía no cambia (salvo lo declarado en `EXPECTED_DATA_CHANGES`), ninguna FK que estaba rellena pasa a `NULL`, `foreign_key_check` vacío e `integrity_check = ok`. Cuando una migración añade una tabla, se amplía la semilla en ese paso (`seedAfter['0003_…']`).
- Script `db:check` (`drizzle-kit check`) como paso de `ci.yml`.
- Al pasar a Drizzle 1.0 (ADR 0009) hay que revisar esta D2: su migrador añade columnas a `__drizzle_migrations` y **sigue** usando una transacción (comprobado en `1.0.0-rc.6`).

### D3. Orden del arranque del almacenamiento (`back`, `src/main/db/startup.ts`)

Todo síncrono, antes de `app.whenReady()`, como hoy:

1. Borrar `backups/*.partial` que hayan quedado.
2. Si **falta** `sona.db` y hay rastro de una anterior → fallo `missing` **sin crear** una BD vacía (D4; detalle en "Precisiones de la implementación"). Abrir `sona.db` y aplicar los `PRAGMA` (D5 de la ADR 0009); un fichero que no es SQLite falla aquí (prueba 13). Comprobar que `PRAGMA foreign_keys` vale 1; si no → `unknown` (`FOREIGN_KEYS_OFF`).
3. `readMigrationState`. Si `newerThanApp` → fallo `newer-version` **sin tocar nada**.
4. Si hay pendientes y migraciones aplicadas → D1 (espacio, `quick_check`, copia).
5. `applyMigrations` si hay pendientes.
6. Rotar copias (D1; nunca toca `damaged/` ni `previous/`).
7. Copiar `settings.json` a `settings` (como hoy), escribir el marcador `userData/sona.db.created` si falta y devolver el almacén SQLite.

Cualquier error de los pasos 2–6 cierra la conexión y devuelve un `StorageFailure` (D4). Igual que hoy, los ajustes pasan a memoria (con `settings.json` si existe) **solo** para elegir el idioma del diálogo.

### D4. Clasificación de los fallos (`back`, `src/main/db/failure.ts`)

```ts
export type StorageFailureKind =
  | 'locked'           // otro programa tiene la BD bloqueada
  | 'inaccessible'     // permisos, carpeta inexistente, fichero de solo lectura, antivirus
  | 'disk-full'
  | 'corrupt'          // no es una BD SQLite o está dañada
  | 'missing'          // falta sona.db pero hubo una antes: no se crea una vacía sin preguntar
  | 'newer-version'    // BD de una versión más nueva de Sona
  | 'backup-failed'    // no se pudo hacer la copia: no se ha migrado
  | 'migration-failed' // la migración falló y se deshizo
  | 'unknown'

export interface StorageFailure {
  kind: StorageFailureKind
  /** Código técnico para el detalle del diálogo: SQLITE_BUSY, ENOSPC, FOREIGN_KEY_CHECK… Nunca rutas ni datos. */
  code: string
  /** Solo en 'disk-full': MB necesarios. */
  requiredMb?: number
  /** Solo en 'migration-failed': tag de la migración que falló. */
  migrationTag?: string
}
export function classifyStorageError(error: unknown, phase: 'open' | 'check' | 'backup' | 'migrate'): StorageFailure
```

| Señal (`error.code` de better-sqlite3 o de Node) | Tipo |
|---|---|
| `SQLITE_BUSY*`, `SQLITE_LOCKED*`, `EBUSY` | `locked` |
| `SQLITE_CANTOPEN*`, `SQLITE_READONLY*`, `SQLITE_PERM`, `SQLITE_AUTH`, `EACCES`, `EPERM` | `inaccessible` |
| `SQLITE_FULL`, `ENOSPC`, o la comprobación de espacio de D1 | `disk-full` |
| `SQLITE_NOTADB`, `SQLITE_CORRUPT*`, `quick_check` distinto de `ok` | `corrupt` |
| Falta `sona.db` y hay rastro de una anterior (D3 paso 2) | `missing` (`DATABASE_MISSING`) |
| `readMigrationState(...).newerThanApp` | `newer-version` |
| Cualquier otro error en la fase `backup` | `backup-failed` |
| Cualquier otro error en la fase `migrate` (incluido `FOREIGN_KEY_CHECK`) | `migration-failed` |
| Resto | `unknown` |

Se compara por prefijo (`SQLITE_IOERR_*`, `SQLITE_BUSY_SNAPSHOT`…); los `SQLITE_IOERR*` cuentan como `inaccessible`. El registro (`logger.error`) guarda `kind`, `code` y el mensaje de SQLite, **sin la ruta** (lleva el nombre de usuario de Windows).

### D5. Diálogo nativo (`back`, `src/main/db/failureDialog.ts`)

Si `startStorage` devuelve un fallo, en `app.whenReady()` y **antes** de crear la ventana y de registrar los handlers IPC, `main` muestra `dialog.showMessageBoxSync` (sin ventana padre; `type: 'error'`, salvo `newer-version`, que es `'warning'`; `noLink: true`; `cancelId` = Salir). Textos del catálogo de `main` (`main.storage.*`, ADR 0012), con el idioma calculado de los ajustes en memoria. El detalle siempre acaba con "Código: {{code}}".

| Tipo | Botones (en este orden; el primero es el predeterminado) |
|---|---|
| `locked` | Reintentar · Salir |
| `inaccessible` | Reintentar · Abrir la carpeta de datos · Salir |
| `disk-full` | Reintentar · Abrir la carpeta de datos · Salir |
| `corrupt` con copias | Restaurar copia… · Abrir la carpeta de datos · Salir |
| `corrupt` sin copias | Empezar con una base de datos vacía… · Abrir la carpeta de datos · Salir |
| `missing` con copias | Restaurar copia… · Reintentar · Abrir la carpeta de datos · Empezar con una base de datos vacía… · Salir |
| `missing` sin copias | Reintentar · Abrir la carpeta de datos · Empezar con una base de datos vacía… · Salir |
| `newer-version` | Salir · Abrir la carpeta de datos |
| `backup-failed` | Reintentar · Abrir la carpeta de datos · Salir |
| `migration-failed` | Abrir la carpeta de datos · Salir |
| `unknown` | Reintentar · Abrir la carpeta de datos · Salir |

- **Reintentar**: vuelve a ejecutar `startStorage`. Si va bien, la app sigue el arranque normal (ver D7 sobre el idioma).
- **Abrir la carpeta de datos**: `shell.openPath(userData)` y vuelve a mostrar el mismo diálogo.
- **Restaurar copia…**: un segundo diálogo de confirmación con la copia más reciente ("¿Restaurar la copia del 5 dic 2026, 21:30?", fecha con `Intl.DateTimeFormat` del idioma efectivo; "Se perderán los cambios posteriores. El fichero dañado se guardará aparte."), botones **Restaurar · Cancelar** (predeterminado Restaurar). Si hay más de una copia, un tercer botón **Elegir otra…** abre otro diálogo, "¿Qué copia de seguridad quieres restaurar?" (`storage.chooseBackup.message`), con hasta 3 copias (una por botón, con su fecha, la más reciente incluida) y **Cancelar** al final. Al elegir una copia se **vuelve a la confirmación con la fecha de esa copia** (nunca se restaura sin confirmar); Cancelar en la lista vuelve a la confirmación con la copia que estaba seleccionada. Cancelar en la confirmación vuelve al diálogo del fallo. Al restaurar: D1 "Restaurar una copia" y reintentar.
- **Empezar con una base de datos vacía…**: confirmación ("Se guardará el fichero dañado en la carpeta de copias por si se puede recuperar. Empezarás sin canciones ni arreglos."), botones **Empezar de cero · Cancelar**, con **Cancelar como opción predeterminada** (`defaultId` = `cancelId` = Cancelar), porque es destructivo: pulsar Intro o Esc no empieza de cero. Si hay copias, al detalle se le añade `storage.startEmptyConfirm.backupsKept`. Mueve los ficheros a `backups/damaged/` y reintenta con `startEmpty: true`, que aparta las copias a `backups/previous/` antes de crear la BD (D1 y D3).
- **Salir**: `app.quit()`.
- No se ofrece **restaurar** en `migration-failed` (la BD está intacta y volvería a fallar) ni en `newer-version` (perdería lo hecho con la versión nueva; lo correcto es actualizar Sona).

**Textos** (`src/main/i18n/locales/es.ts` y `en-GB.ts`; claves en inglés, ADR 0012 D11):

| Clave | `es` | `en-GB` |
|---|---|---|
| `storage.title` | Sona | Sona |
| `storage.locked.message` | Otro programa está usando la base de datos de Sona. | Another app is using Sona's database. |
| `storage.locked.detail` | Puede que la tengas abierta en un visor de SQLite. Ciérralo y pulsa Reintentar. | It may be open in an SQLite viewer. Close it and select Try again. |
| `storage.inaccessible.message` | Sona no puede leer ni escribir su base de datos. | Sona can't read or write its database. |
| `storage.inaccessible.detail` | Comprueba que la carpeta de datos existe y que el antivirus no la bloquea. | Check that the data folder exists and that your antivirus isn't blocking it. |
| `storage.diskFull.message` | No hay espacio suficiente en el disco. | There isn't enough space on the disk. |
| `storage.diskFull.detail` | Sona necesita al menos {{required}} libres. Libera espacio y pulsa Reintentar. | Sona needs at least {{required}} of free space. Free up some space and select Try again. |
| `storage.corrupt.message` | La base de datos de Sona está dañada. | Sona's database is damaged. |
| `storage.corrupt.detailWithBackup` | Puedes restaurar la copia de seguridad más reciente ({{date}}). Se perderán los cambios posteriores y el fichero dañado se guardará aparte. | You can restore the most recent backup ({{date}}). Any later changes will be lost, and the damaged file will be kept separately. |
| `storage.corrupt.detailNoBackup` | No hay copias de seguridad. Puedes empezar con una base de datos vacía; el fichero dañado se guardará aparte por si se puede recuperar. | There are no backups. You can start with an empty database; the damaged file will be kept separately in case it can be recovered. |
| `storage.missing.message` | No se encuentra la base de datos de Sona. | Sona can't find its database. |
| `storage.missing.detailWithBackup` | Puede que se haya movido o borrado, o que el antivirus la haya puesto en cuarentena. Si la recuperas, déjala en la carpeta de datos con el nombre sona.db y pulsa Reintentar. También puedes restaurar la copia de seguridad más reciente ({{date}}) o empezar con una base de datos vacía. | It may have been moved or deleted, or quarantined by your antivirus. If you recover it, put it back in the data folder as sona.db and select Try again. You can also restore the most recent backup ({{date}}) or start with an empty database. |
| `storage.missing.detailNoBackup` | Puede que se haya movido o borrado, o que el antivirus la haya puesto en cuarentena. Si la recuperas, déjala en la carpeta de datos con el nombre sona.db y pulsa Reintentar. También puedes empezar con una base de datos vacía. | It may have been moved or deleted, or quarantined by your antivirus. If you recover it, put it back in the data folder as sona.db and select Try again. You can also start with an empty database. |
| `storage.newerVersion.message` | Esta base de datos es de una versión más reciente de Sona. | This database is from a newer version of Sona. |
| `storage.newerVersion.detail` | Instala la última versión de Sona para abrirla. Tus datos no se han modificado. | Install the latest version of Sona to open it. Your data hasn't been changed. |
| `storage.backupFailed.message` | No se ha podido hacer la copia de seguridad antes de actualizar la base de datos. | Sona couldn't make a backup before updating its database. |
| `storage.backupFailed.detail` | Para no poner en riesgo tus datos, Sona no la ha actualizado. | To keep your data safe, Sona hasn't updated it. |
| `storage.migrationFailed.message` | No se ha podido actualizar la base de datos a esta versión de Sona. | Sona couldn't update its database to this version. |
| `storage.migrationFailed.detail` | Tus datos no han cambiado: la actualización se ha deshecho. Hay una copia de seguridad en la carpeta de datos. | Your data hasn't changed: the update was undone. There's a backup in the data folder. |
| `storage.unknown.message` | Sona no ha podido abrir su base de datos. | Sona couldn't open its database. |
| `storage.code` | Código: {{code}} | Code: {{code}} |
| `storage.restoreConfirm.message` | ¿Restaurar la copia del {{date}}? | Restore the backup from {{date}}? |
| `storage.restoreConfirm.detail` | Se perderán los cambios posteriores. El fichero dañado se guardará aparte. | Any later changes will be lost. The damaged file will be kept separately. |
| `storage.chooseBackup.message` | ¿Qué copia de seguridad quieres restaurar? | Which backup do you want to restore? |
| `storage.startEmptyConfirm.message` | ¿Empezar con una base de datos vacía? | Start with an empty database? |
| `storage.startEmptyConfirm.detail` | El fichero dañado se guardará en la carpeta de copias por si se puede recuperar. Empezarás sin canciones ni arreglos. | The damaged file will be kept in the backups folder in case it can be recovered. You'll start with no songs or arrangements. |
| `storage.startEmptyConfirm.detailMissing` | Empezarás sin canciones ni arreglos. | You'll start with no songs or arrangements. |
| `storage.startEmptyConfirm.backupsKept` | Las copias de seguridad que hay se guardarán aparte, en backups\previous, y no se borrarán. | The existing backups will be kept separately, in backups\previous, and won't be deleted. |
| `storage.button.retry` / `openFolder` / `quit` | Reintentar / Abrir la carpeta de datos / Salir | Try again / Open data folder / Quit |
| `storage.button.restore` / `restoreConfirm` / `chooseOther` | Restaurar copia… / Restaurar / Elegir otra… | Restore backup… / Restore / Choose another… |
| `storage.button.startEmpty` / `startEmptyConfirm` / `cancel` | Empezar con una base de datos vacía… / Empezar de cero / Cancelar | Start with an empty database… / Start afresh / Cancel |

`{{required}}` llega formateado con `Intl.NumberFormat(locale, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 })`. Los textos pasan el test de paridad y el de ortografía británica de la ADR 0012. (Por eso `storage.locked.message` dice "Another app…" y no "Another program…": "program" no pasa el test de ortografía británica de la ADR 0012 D11.)

### D6. Sin modo degradado navegable

- Si la BD no está disponible, **la ventana principal no se abre**: solo el diálogo de D5 hasta que se resuelve o se sale.
- Los ajustes en memoria se mantienen únicamente para que el diálogo salga en el idioma correcto.
- Los errores de la BD **después** del arranque (por ejemplo `SQLITE_FULL` al guardar) no son de esta ADR: los devolverán los handlers con códigos de error de la ADR 0008 cuando existan los repositorios de canciones y arreglos (`back` propondrá los códigos `STORAGE_*` al añadirlos).

### D7. Arranque en `src/main/index.ts` (`back`)

- `startStorage` devuelve `{ status: 'ready', database, settings } | { status: 'failed', failure, settings }`.
- El idioma se calcula como hoy con `storage.settings` (antes de `ready`, para el `--lang`).
- En `whenReady`: si `failed`, bucle de D5. Si un "Reintentar" o una restauración va bien, el servicio de i18n debe pasar a usar el almacén SQLite (por ejemplo, un `SettingsStore` intercambiable o volver a crear el servicio **sin** volver a fijar `--lang`, que ya no tendría efecto). Después, IPC y ventana como hoy.
- `will-quit` cierra la BD como hoy.

---

## Precisiones de la implementación (2026-12-05)

Decisiones que tomó `back` al implementar esta ADR (PR #16) y que el texto anterior no fijaba. Revisadas contra el código; son parte de la decisión.

**D1 (`backup.ts`)**
- **Espacio libre que no se puede medir.** Si `fs.statfsSync` lanza (unidad de red, permisos…), se registra un aviso (`logger.warn`) y se sigue: no se bloquea la migración por no poder medir. Si de verdad falta espacio, `VACUUM INTO` o la migración fallan con `SQLITE_FULL`, que se clasifica como `disk-full` (D4) y la transacción se deshace igual.
- **Si falla la rotación** de copias antiguas, solo se registra un aviso y la app arranca: la copia y la migración ya salieron bien, y lo único que pasa es que queda alguna copia de más. Solo se rota si en este arranque se hizo una copia.
- **Restaurar una copia** (`restoreBackup`): si después de apartar la BD a `damaged/` falla la copia o el renombrado, se borra el `.restoring` y **se devuelven a su sitio** los ficheros apartados antes de lanzar el error, para no arrancar por error con una BD vacía. La copia elegida no se toca (se copia, no se mueve).
- **Apartar a `damaged/`** (`moveDatabaseToDamaged`): **nunca pisa ficheros**. El nombre es `sona-<AAAAMMDD-HHmmss UTC>.db` (con `-wal` y `-shm` si existen) y, si ya existe alguno de los tres, se usa `sona-<fecha>-2.db`, `-3`… Si falla a mitad, devuelve a su sitio los ya movidos y lanza.
- Si no se conoce el *tag* de la última migración aplicada (la BD tiene un `created_at` que no está en el *journal*), el nombre de la copia lleva `unknown` en su lugar. Si ya existe una copia con el mismo nombre (mismo segundo), no se sobrescribe: falla como `backup-failed`.
- Al restaurar (`restored: true`) no se hace copia, `quick_check` ni comprobación de espacio antes de migrar, y no se rota (D1, "Restaurar una copia" paso 3).
- Solo se borran los `.partial` que empiezan por `sona-`.

**D2 (`migrator.ts`)**
- `readMigrationState` **solo crea** `__drizzle_migrations` **si falta** (comprueba `sqlite_master` antes): así no escribe nada en una BD que no se va a tocar, como la de una versión más nueva.
- `MigrationState.pending` usa el tipo `Migration` (`MigrationMeta` de Drizzle + `tag`), que se obtiene emparejando `readMigrationFiles` con `meta/_journal.json`; si no coinciden, lanza.
- `MigrationError.migrationTag`: en un error de SQL, la migración que se estaba aplicando; si falla el `BEGIN IMMEDIATE`, la primera pendiente; en `FOREIGN_KEY_CHECK`, **la última del lote**, porque la comprobación se hace una vez al final y no se puede saber qué migración rompió la FK.
- Códigos propios de `MigrationError`: `FOREIGN_KEY_CHECK` y `NEWER_VERSION` (además de los de SQLite). `MigrationError` significa siempre "la transacción se deshizo".
- **FK que no se reactivan tras un `COMMIT` correcto** (paso 6). La BD **ya está migrada**, así que no es un `MigrationError` ni un `migration-failed` (cuyo texto dice "la actualización se ha deshecho", que sería falso): `applyMigrations` lanza `ForeignKeysNotRestoredError` (`code = 'FOREIGN_KEYS_NOT_RESTORED'`, con el error original en `cause`), tanto si falla el `PRAGMA foreign_keys = ON` como si falla su lectura o no vale 1. `startStorage` lo captura, registra un aviso, **cierra la conexión y abre otra** (`openDatabase` activa las FK) y comprueba que `foreign_keys` vale 1. Si sigue sin FK → fallo `unknown` con código `FOREIGN_KEYS_OFF` (Reintentar · Abrir la carpeta de datos · Salir); Reintentar **no repite la migración**, porque ya no está pendiente. Si la reapertura lanza, se clasifica como fallo de la fase `open`. Si la reapertura va bien, el arranque sigue (rotación de copias incluida).
- Si falla la migración (y se hace `ROLLBACK`) **y además** falla reactivar las FK, manda el error de la migración: `MigrationError` → `migration-failed`. La conexión se cierra igualmente y la siguiente vuelve a activar las FK al abrir.
- `migrateToLatest(sqlite, folder)` (estado + aplicar, lanza si la BD es más nueva) es solo para tests y BD en memoria (`testDatabase.ts`); la app usa `readMigrationState` + `applyMigrations` desde `startup.ts`.

**D3 (`startup.ts`)**
- **FK en cada arranque.** Tras abrir la BD (paso 2) se comprueba que `PRAGMA foreign_keys` vale 1; si no → `unknown` (`FOREIGN_KEYS_OFF`), sin leer ni migrar nada. Es la misma comprobación que se hace tras reabrir en el caso de `ForeignKeysNotRestoredError` (D2).
- **No crear una BD vacía por error** (`missing`). `new Database()` crea el fichero si no existe, así que una `sona.db` movida, borrada o puesta en cuarentena por el antivirus haría arrancar en silencio con una librería vacía (y, con el tiempo, la rotación borraría las copias buenas). Por eso, antes de abrir: si **falta** `sona.db` y hay **rastro** de una anterior (`hasPreviousDatabaseTraces` en `backup.ts`), fallo `missing` con código `DATABASE_MISSING`, sin crear nada. Cuenta como rastro cualquiera de:
  - el **marcador** `userData/sona.db.created` (`DATABASE_MARKER_FILE_NAME`), un fichero de texto que el arranque escribe (si falta) cada vez que la BD abre bien, en el paso 7; si no se puede escribir, solo se registra un aviso;
  - un `sona.db-wal` suelto;
  - alguna copia en `backups/` (las que cumplen el patrón de D1);
  - algún fichero `sona-*` en `backups/damaged/` (por ejemplo, tras apartar la BD sin poder devolverla a su sitio).
  
  Si no se puede leer alguna de esas carpetas (salvo que no exista), se lanza el error y se clasifica en la fase `open` (por ejemplo `inaccessible`): mejor un fallo que crear una BD vacía a ciegas.
- **Solo se crea `sona.db`** en el primer arranque de verdad (sin ningún rastro) o con `startEmpty: true`, que solo pasa el diálogo tras confirmar "Empezar con una base de datos vacía" (desde `missing` o desde `corrupt`).
- **Copias de la BD anterior al empezar vacía** (decisión de la autora, 2026-12-06; D1). Con `startEmpty: true` y sin `sona.db`, antes de abrir (y por tanto de crear) la BD, `startStorage` llama a `moveBackupsToPrevious`: mueve las copias con el patrón de D1 de `backups/` a `backups/previous/` sin pisar nombres (si ya existe, `-2`, `-3`…). Un fichero `sona-*` en `previous/` cuenta como **rastro** de una BD anterior, igual que `damaged/`.
  - Si alguna no se puede mover, se devuelven a `backups/` las ya movidas (si tampoco se puede, se quedan en `previous/`), se lanza el error y **no se crea la BD**: se clasifica en la fase `open` (`inaccessible`, `locked`…) y el diálogo muestra ese fallo. Nunca se pierde una copia.
  - **Caso límite aceptado:** si las copias se apartan bien pero después falla la apertura de la BD nueva, el siguiente arranque da `missing` **sin copias que restaurar** (las de `previous/` no se ofrecen). Se recuperan a mano desde "Abrir la carpeta de datos" (moviendo una a `backups/` o dejándola como `sona.db`).

**D4 (`failure.ts`)**
- Las comprobaciones propias lanzan `StorageFailureError`, que `classifyStorageError` devuelve tal cual, con estos códigos: `DISK_SPACE` (comprobación de espacio, con `requiredMb`), `QUICK_CHECK` (`corrupt`), `NEWER_VERSION`, `DATABASE_MISSING` (`missing`) y `FOREIGN_KEYS_OFF` (`unknown`).
- El código se busca también en la cadena de `cause` (hasta 5 niveles), para clasificar bien un `SQLITE_BUSY` envuelto en un `MigrationError`.
- `safeErrorMessage` quita las rutas del mensaje que se registra; de los errores de `fs` de Node solo guarda la llamada (`open`, `rename`…).

**D5 (`failureDialog.ts`)**
- En `migration-failed` el código del detalle lleva el *tag*: "Código: FOREIGN_KEY_CHECK (0003_…)".
- Los diálogos de confirmación y de elegir copia son `type: 'question'`. `unknown` no tiene texto de detalle propio: solo "Código: …".
- En `disk-full` sin `requiredMb` (error `SQLITE_FULL`/`ENOSPC` real, sin comprobación previa), el texto muestra 50 MB (el margen fijo).
- Si restaurar o apartar la BD falla, el error se clasifica (como en la fase `open`), se registra sin rutas y se vuelve a mostrar el diálogo con ese fallo. El bucle nunca lanza por errores de la BD.
- Si no se pueden listar las copias, se registra un aviso y se trata como "sin copias".
- **Caso `missing`** (`type: 'error'`; Salir es el `cancelId`, como en el resto). Botones: con copias, **Restaurar copia… · Reintentar · Abrir la carpeta de datos · Empezar con una base de datos vacía… · Salir**; sin copias, **Reintentar · Abrir la carpeta de datos · Empezar con una base de datos vacía… · Salir**. Textos `main.storage.missing.message` y `detailWithBackup`/`detailNoBackup` (tabla de D5). Reintentar sirve para cuando la usuaria devuelve `sona.db` a la carpeta. "Restaurar copia…" usa la misma confirmación y lista que `corrupt`; como no hay `sona.db`, solo se apartan a `damaged/` los `-wal`/`-shm` sueltos, si los hay.
- **"Empezar con una base de datos vacía…"** en `missing` usa la misma confirmación (Cancelar predeterminado) con el detalle `storage.startEmptyConfirm.detailMissing` ("Empezarás sin canciones ni arreglos.": no hay fichero dañado que guardar). Aparta los `-wal`/`-shm` sueltos a `damaged/` y reintenta con `startEmpty: true`.
- **Confirmación de "Empezar con una base de datos vacía" con copias** (en `missing` y en `corrupt`): el detalle (`detail` o `detailMissing`) va seguido, separado por un espacio, de `storage.startEmptyConfirm.backupsKept` ("Las copias de seguridad que hay se guardarán aparte, en backups\previous, y no se borrarán."). Sin copias, no se añade.
- `retry` recibe `{ restored, startEmpty }`: `restored: true` tras restaurar una copia, `startEmpty: true` tras confirmar "Empezar con una base de datos vacía" (en `corrupt` y en `missing`). En el resto de casos, los dos son `false`.

**D7 (`index.ts`)**
- El almacén de ajustes es **intercambiable** (`createSwitchableSettingsStore`): empieza con los ajustes en memoria si la BD falla y, tras recuperarla desde el diálogo (Reintentar, Restaurar o Empezar de cero), pasa a la tabla `settings` con `settingsStore.use(...)`.
- **El idioma de la sesión no cambia** tras la recuperación: `--lang` ya está fijado y el servicio de i18n conserva el idioma efectivo con el que arrancó. La preferencia guardada en la BD se aplica en el **siguiente arranque**. Consecuencia aceptada: en ese caso raro, Ajustes puede mostrar como preferencia un idioma distinto del que se está usando hasta reiniciar.

**Pregunta sobre las copias al empezar con una BD vacía (respondida por la autora el 2026-12-06).** Si se empezaba con una BD vacía teniendo copias de la anterior (desde `missing` o desde `corrupt`), esas copias seguían en `backups/` y la rotación de D1 las iría borrando tras tres migraciones de la BD nueva. **Respuesta:** se apartan a `backups/previous/` y nunca se borran (D1, D3 y D5; implementado en el commit e78aac8).

---

## Plan de implementación

**`back`** (un ticket Task, orden sugerido):
1. `client.ts`: separar `openDatabase` en abrir + `PRAGMA` y exponer `RawSqlite`; quitar `migrate()` de Drizzle.
2. `migrator.ts` (D2) + `migrator.test.ts` con `__fixtures__/fk-rebuild/` (generadas con drizzle-kit en una carpeta temporal, como en "Pruebas realizadas").
3. `migrations.test.ts` (conservación de datos con las migraciones reales) y `src/main/db/migrations/README.md` con las reglas de D2.
4. `backup.ts` (D1: espacio, `quick_check`, `VACUUM INTO`, validación, rotación, restaurar, mover a `damaged/`) + tests en una carpeta temporal del sistema.
5. `failure.ts` (D4) + tests con errores simulados (`{ code: 'SQLITE_BUSY' }`, etc.) y reales (fichero basura → `SQLITE_NOTADB`).
6. `startup.ts` (D3) y su test: BD nueva sin copia; BD con pendientes → una copia; copia fallida → no migra; migración fallida → BD intacta y copia conservada; BD más nueva → no se toca.
7. Catálogo `main.storage.*` en `es` y `en-GB` (D5) y `failureDialog.ts` con `dialog` y `shell` inyectados (test del bucle con un diálogo falso: Reintentar, Abrir carpeta, Restaurar, Empezar de cero, Salir).
8. `index.ts` (D7).
9. `package.json`: script `db:check` (`drizzle-kit check`); `ci.yml`: paso `npm run db:check`.
10. Prueba manual en Windows con `npm run build:unpack`: BD normal; BD con una migración nueva (comprobar la copia en `%APPDATA%\Sona\backups`); fichero basura en `sona.db` (diálogo `corrupt`); `sona.db` abierto con escritura pendiente en DB Browser for SQLite (`locked`).

**`front`:** nada en esta ADR (D6).

**`arquitecto`:** actualizar la ADR 0009 D5 con una nota "las migraciones las aplica el migrador de la ADR 0013" al aceptarse esta. (Hecho el 2026-12-05.)

---

## Consecuencias

**Positivas**
- Desaparece una pérdida de datos **silenciosa y comprobada** (prueba 2) en la primera migración que reconstruya `songs` o `arrangements`, que es un cambio de esquema muy normal.
- Antes de cada cambio de esquema hay una copia validada, y la usuaria se entera de cualquier problema con un mensaje claro y una salida.
- Se detecta la BD de una versión más nueva, que Drizzle ignora.
- Se mantiene el flujo estándar de drizzle-kit para generar migraciones.

**Negativas / costes**
- ~60 líneas de migrador propio que imitan el formato de la tabla de Drizzle 0.45; hay que revisarlas al pasar a Drizzle 1.0 (lo avisa el test).
- Hasta ~3 veces el tamaño de la BD en copias (estimado < 60 MB al principio, ≈ 375 MB con uso intenso).
- Las copias solo se hacen al migrar: una BD que se dañe meses después de la última migración solo se puede restaurar a esa fecha (ver preguntas).
- El arranque con migraciones tarda algo más (`quick_check` + `VACUUM INTO`: decenas o cientos de ms).

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Una migración que borra datos a propósito pasa el test sin declararse | El test exige declararlo en `EXPECTED_DATA_CHANGES`. |
| Drizzle cambia el formato de `__drizzle_migrations` | Test de compatibilidad (prueba 5) en `migrator.test.ts`; revisar al pasar a 1.0. |
| Alguien edita una migración ya fusionada | Regla en el README de migraciones; `drizzle-kit check` en CI. |
| Disco casi lleno | Comprobación previa de espacio; nunca se borran copias antes de que la migración termine bien. |
| Copias con datos personales | Están en la misma carpeta de usuario que la BD; no salen del PC. |

---

## Respuestas de la autora (2026-12-05)

La autora acepta las seis recomendaciones:

1. **Copias automáticas al migrar:** se conservan **3**.
2. **Copias periódicas:** **sí, más adelante**, cuando haya datos reales (MVP parte 1), en un ticket aparte. No entran en esta ADR.
3. **Migrador:** **propio** (D2), no la alternativa mínima.
4. **Modo degradado:** **se quita** (D6); no hay botón "Abrir sin guardar".
5. **BD dañada sin copias:** se ofrece **"Empezar con una base de datos vacía"**, guardando aparte la dañada en `backups/damaged/`.
6. **Pantalla de copias en Ajustes:** **más adelante**, cuando haya copias periódicas (trabajo de `front` y un dominio IPC nuevo).

## Preguntas para la autora (respondidas arriba)

1. **¿Cuántas copias automáticas conservamos?** Recomendado: **3** (unos 60 MB al principio).
2. **¿Copias también periódicas, no solo al migrar?** Por ejemplo, una al arrancar si la última tiene más de 7 días, conservando 3 de este tipo aparte. Protege contra daños fuera de las actualizaciones y cuesta lo mismo en disco. Recomendado: **sí, pero cuando haya datos reales** (con el MVP parte 1), en un ticket aparte.
3. **¿Migrador propio (D2, recomendado) o la alternativa mínima** (`foreign_keys = OFF` alrededor de `migrate()` de Drizzle, 3 líneas, sin poder deshacer si la comprobación falla y sin detectar una BD más nueva)?
4. **¿Sin modo degradado (D6, recomendado)** o prefieres un botón "Abrir sin guardar" que abra la app con un aviso permanente y sin poder guardar nada?
5. **Si no hay copias y la BD está dañada**, ¿te parece bien ofrecer "Empezar con una base de datos vacía" (guardando aparte la dañada), o prefieres que solo se pueda salir y abrir la carpeta?
6. **¿Una opción en Ajustes para ver y restaurar copias** o abrir la carpeta de copias? No está en esta ADR (sería trabajo de `front` y un dominio IPC nuevo). Recomendado: **más adelante**, cuando haya copias periódicas.

---

## Fuentes (consultadas el 2026-12-05)

- Código de `drizzle-orm` 0.45.4: `sqlite-core/dialect.js` (`SQLiteSyncDialect.migrate`) y `migrator.js` (`readMigrationFiles`); `drizzle-kit` 0.31.11: `bin.cjs` (`SQLiteRecreateTableConvertor`); `drizzle-orm@1.0.0-rc.6` (`up-migrations/sqlite-program.js`, `runner.atomically`), descargado con `npm pack` en una carpeta temporal. Versiones con `npm view drizzle-orm dist-tags` (`latest` 0.45.4, `rc` 1.0.0-rc.6).
- SQLite, claves foráneas (`PRAGMA foreign_keys` no tiene efecto dentro de una transacción; `DROP TABLE` hace un `DELETE` implícito): https://www.sqlite.org/foreignkeys.html
- SQLite, procedimiento de 12 pasos para cambios de esquema: https://www.sqlite.org/lang_altertable.html#otheralter
- SQLite, `VACUUM INTO`: https://www.sqlite.org/lang_vacuum.html#vacuuminto
- SQLite, códigos de resultado (`SQLITE_BUSY`, `SQLITE_NOTADB`, `SQLITE_CORRUPT`, `SQLITE_FULL`…): https://www.sqlite.org/rescode.html
- better-sqlite3, API (`backup()`, `pragma()`): https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md
- Electron, `dialog.showMessageBoxSync` y `shell.openPath`: https://www.electronjs.org/docs/latest/api/dialog y https://www.electronjs.org/docs/latest/api/shell
- Node.js 24, `fs.statfsSync`: https://nodejs.org/docs/latest-v24.x/api/fs.html#fsstatfssyncpath-options
- Casos del mismo problema con Drizzle (cascadas al reconstruir tablas en Cloudflare D1, donde el `PRAGMA` tampoco tiene efecto): https://developers.cloudflare.com/d1/sql-api/foreign-keys/ y https://brachkow-com.pages.dev/notes/d1-on-delete-cascade/ ; ejemplo de reconstrucción con FK en el repo de Drizzle: https://github.com/drizzle-team/drizzle-orm/issues/2384
