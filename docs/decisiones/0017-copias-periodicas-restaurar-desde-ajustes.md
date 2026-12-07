# 0017 — Copias de seguridad periódicas y restaurar una copia desde Ajustes
Estado: aceptada (2026-12-07)
Fecha: 2026-12-07

> Documento del agente `arquitecto`. Ticket SONA-41. **Amplía** la ADR 0013 (D1 copias, D3 orden del arranque, D5 diálogo de fallo), que sigue vigente en todo lo que esta no cambia. Añade un dominio IPC nuevo según la ADR 0008 y una sección de Ajustes a la ADR 0015 (`SETTINGS_SECTIONS`).
> Revisado en el repo el 2026-12-07: `src/main/db/backup.ts`, `startup.ts`, `failure.ts`, `failureDialog.ts`, `client.ts`, `migrator.ts` y `src/main/index.ts` (rama `SONA-41-copias`, base `develop` en e2d0d42).

---

## Contexto

Lo que ya existe (ADR 0013, implementado):

- BD en `userData/sona.db` (WAL). Copias en `userData/backups/` con el nombre `sona-<AAAAMMDD-HHmmss UTC>-v<versión app>-<tag última migración>.db`, hechas con `VACUUM INTO` a un `.partial`, validadas en solo lectura (`quick_check = ok` y mismas filas en `__drizzle_migrations`) y renombradas (`createBackup`). Solo se hacen **antes de migrar**; se conservan 3 (`rotateBackups`, solo ficheros con el patrón directamente en `backups/`).
- `backups/damaged/`: BD dañadas apartadas (`moveDatabaseToDamaged`). `backups/previous/`: copias de una BD anterior al empezar con una vacía (`moveBackupsToPrevious`). Ninguna de las dos se borra nunca ni se rota.
- Restaurar **solo al arrancar**, desde el diálogo de fallo (`runStorageRecovery` → `restoreBackup`): aparta la BD a `damaged/`, copia la elegida a `sona.db.restoring`, la renombra a `sona.db` y vuelve a ejecutar `startStorage({ restored: true })`.
- Todo el arranque de la BD es síncrono y anterior a `app.whenReady()` (ADR 0012 D3). La conexión la comparten el almacén de ajustes, los secretos, la IA y los repositorios.

Lo que falta (SONA-41): copias que no dependan de que haya una actualización (una BD puede dañarse meses después de la última migración, ADR 0013 "Consecuencias"), y poder ver y restaurar copias con la app abierta.

El problema de fondo de restaurar con la app abierta: en Windows `sona.db` está abierto (y bloqueado) mientras la app funciona, y la misma conexión la usan varios servicios de `main`. Sustituir el fichero en caliente obligaría a cerrar y reabrir todo eso.

---

## Opciones consideradas

### 1. Cuándo hacer la copia periódica

| Opción | Pros | Contras |
|---|---|---|
| **A. Síncrona dentro de `startStorage`, después de migrar** (recomendada) | Reutiliza `createBackup` tal cual (ya probado). Ocurre antes de que nadie escriba: sin carreras con guardados ni con el cierre. Fácil de testear (como el resto de `startup.test.ts`). | Una vez por semana el arranque tarda lo que tarden `quick_check` + `VACUUM INTO` (decenas de ms con la BD actual; quizá ~1 s con uso intenso, a medir). |
| B. Tras abrir la ventana, en el hilo principal | La ventana aparece antes. | better-sqlite3 es síncrono: bloquea igual el proceso principal, solo que con la ventana ya abierta (el IPC se congela justo cuando la pantalla pide datos). Peor percepción, no mejor. |
| C. En un *worker thread* con su propia conexión | No bloquea nada. | Otro punto de entrada que empaquetar con electron-vite, módulo nativo cargado en un *worker*, concurrencia con escrituras y con el cierre de la app. Complejidad que hoy no se justifica. |

### 2. Cómo restaurar con la app abierta

| Opción | Pros | Contras |
|---|---|---|
| **A. Marcador + reinicio inmediato** (recomendada): el handler valida, escribe `sona.db.restore-pending` y llama a `app.relaunch()` + `app.quit()`; el **siguiente arranque**, antes de abrir la BD como siempre, hace la copia de la BD actual y la sustitución | Todo lo que toca ficheros ocurre en el mismo punto y del mismo modo que la restauración que ya existe: **sin conexión abierta**, sin renderer, sin servicios que tengan la BD. Si algo falla, el arranque normal y su diálogo ya saben qué hacer. `app.quit()` cierra la conexión limpiamente en `will-quit`. | Hace falta un marcador y un paso nuevo en el arranque. |
| B. En caliente: cerrar la ventana y la conexión, sustituir el fichero y `app.relaunch()` + `app.exit()` | Sin marcador. | Hay que cerrar en orden ventana, servicios y conexión dentro de un handler IPC; si la sustitución falla a mitad, la app está viva sin BD y sin ventana. `app.exit()` no emite `will-quit` (no cerraría la BD). Mucho más difícil de probar. |
| C. Marcador sin reinicio ("se aplicará la próxima vez que abras Sona") | Lo más simple. | La usuaria sigue trabajando sobre una BD que va a sustituirse: lo que haga después se pierde (queda solo en la copia de seguridad). Confuso. |

Electron documenta que `app.relaunch()` no sale por sí solo y que hay que llamar a `app.quit()` o `app.exit()` después; el *relauncher* de Electron espera a que el proceso padre termine antes de lanzar el nuevo, así que el bloqueo de instancia única (`requestSingleInstanceLock`) ya está libre cuando arranca la nueva instancia.

### 3. De dónde salen los metadatos de la lista

| Opción | Pros | Contras |
|---|---|---|
| **A. Del nombre del fichero + carpeta + `stat`** (recomendada) | Ya es así en la ADR 0013 (fecha, versión de la app y *tag*). La carpeta da el tipo. `statSync` da el tamaño. No abre ninguna BD para listar. | Si alguien renombra un fichero, deja de listarse (aceptable: se ve en la carpeta). |
| B. *Sidecar* JSON por copia | Más campos libres. | Dos ficheros que pueden desincronizarse; más casos de error. |
| C. Abrir cada copia y leer `user_version`/`__drizzle_migrations` | Dato "real". | Lento y frágil (abrir N BD para pintar una lista); Sona no usa `user_version`. |

---

## Decisión

### D1. Copias periódicas (`back`, `src/main/db/`)

- **Frecuencia: 7 días**, medidos desde la copia periódica más reciente (fecha del nombre, UTC). Se hace una si **no hay ninguna** periódica, si la más reciente tiene **7 días o más**, o si su fecha está **más de 1 día en el futuro** (reloj del PC cambiado; si no, nunca se volvería a copiar).
- **Cuántas: 3** (`PERIODIC_BACKUPS_TO_KEEP = 3`), aparte de las 3 de migración. Unas 3 semanas de uso cubiertas. Disco: hasta 6 copias (≈ 120 MB al principio, ≈ 750 MB con uso intenso según las cifras de la ADR 0013).
- **Dónde y con qué nombre:** `userData/backups/periodic/`, con **el mismo patrón de nombre** de la ADR 0013 D1 (`sona-<fecha UTC>-v<versión>-<tag>.db`). El tipo lo da la carpeta. Así se reutilizan `backupFileName`/`parseBackupFileName` y la rotación de las de migración (que solo mira ficheros directamente en `backups/`) **no puede tocarlas**, ni la de las periódicas a las de migración, `damaged/` o `previous/`.
- **Cuándo:** síncrona, en `startStorage`, como **paso 6b** (tras migrar y rotar las de migración, antes de copiar `settings.json`). Opción 1A. Se registra la duración (`logger.info('db: copia periódica hecha', { ms })`); si en uso real pasa de ~1 s, se reabre la opción 1C.
- **No se hace** si: el arranque ha fallado; la BD se ha creado en este arranque (`state.lastAppliedMillis === null` antes de migrar: no hay nada que guardar); `startEmpty`; `restored` (lo que hay ya es una copia); o se acaba de aplicar una restauración pendiente (D3).
- **Cómo** (todo dentro de un `try` que **nunca** hace fallar el arranque):
  1. `ensureFreeSpace` (misma fórmula de la ADR 0013). Sin espacio → `logger.warn` y se salta.
  2. `ensureNotCorrupt(sqlite)` sobre la BD en uso. Si no da `ok` → `logger.error('db: quick_check falla; no se hace la copia periódica')`, **no se copia y no se rota** (una BD dañada no debe empujar fuera a las copias buenas). La app arranca igual (no cambia el comportamiento actual del arranque).
  3. `createBackup` con un parámetro nuevo `dir` (por defecto `backups/`; aquí `backups/periodic/`) y el *tag* de la última migración **ya aplicada** (tras migrar en este arranque).
  4. Solo si el paso 3 fue bien: `rotatePeriodicBackups(userDataDir)` (deja las 3 más recientes de `periodic/`).
  5. Cualquier excepción → `logger.warn('db: no se pudo hacer la copia periódica', { code, message: safeErrorMessage(error) })` y se sigue.
- Si en el mismo arranque se hizo una copia de migración, la periódica se hace igualmente (cuesta un `VACUUM INTO` más solo en los arranques con actualización; mantiene la regla simple y el criterio del ticket).

### D2. Cambios en lo que ya existe (`backup.ts`, `startup.ts`, `failureDialog.ts`)

Tipos de copia: `'migration'` (`backups/`), `'periodic'` (`backups/periodic/`) y `'previous'` (`backups/previous/`). `damaged/` **no** es un tipo: no se lista ni se ofrece.

- **Diálogo de fallo (ADR 0013 D5), "Restaurar copia…":** ofrece las de **migración y periódicas** juntas, de la más reciente a la más antigua (hoy solo las de migración). Las periódicas suelen ser las más recientes: son las que más datos salvan. `previous/` sigue sin ofrecerse ahí.
- **`hasPreviousDatabaseTraces`:** cuenta también cualquier copia en `periodic/`.
- **`moveBackupsToPrevious`** (empezar con una BD vacía): aparta también las de `periodic/` a `previous/`, con la misma regla de no pisar y deshacer si falla.
- **`removePartialBackups`:** limpia también los `.partial` de `periodic/` y `previous/` (la copia de seguridad de D3 se escribe en `previous/`).
- **Listado de `previous/`:** `freeName` puede haber añadido `-2`, `-3`… antes de `.db`. Al interpretar el nombre, un sufijo final `-<n>` se quita del *tag* (los *tags* de drizzle-kit usan `_`, nunca `-`).
- **`createBackup`** acepta `dir`; **`rotateBackups`** acepta `dir` (o se crea `rotatePeriodicBackups`). Nunca se rota `previous/`.
- **Validación en solo lectura de una copia que se va a restaurar:** `readMigrationState` hoy llama a `ensureMigrationsTable` (escribe), así que no sirve con una conexión `readonly`. Hace falta una variante de solo lectura (`readBackupMigrationState(sqlite, migrationsFolder)`) que lea `max(created_at)` de `__drizzle_migrations` y lo compare con la última migración de la app; si la tabla no existe, la copia no es válida.

### D3. Restaurar una copia con la app abierta (opción 2A)

**Al pedirlo** (handler `backups:restore`, D5):

1. Resolver `id` → copia (D4). Si no existe → `NOT_FOUND`.
2. Abrirla en solo lectura: `quick_check = ok` y `readBackupMigrationState`. Si no abre, no es SQLite, falla `quick_check` o no tiene tabla de migraciones → `BACKUP_INVALID`. Si es de un esquema **más nuevo** que la app → `BACKUP_NEWER_VERSION` (**no se puede restaurar**: la app no sabría usarla y el arranque daría `newer-version`). Cerrarla.
3. Espacio libre: `tamaño de sona.db (+ -wal) + tamaño de la copia + 50 MB` (la copia de la BD actual y la copia elegida). Si no hay → `DISK_FULL` con `{ requiredMb }`.
4. Escribir el marcador `userData/sona.db.restore-pending` (JSON `{ "version": 1, "id": "<id>", "requestedAt": "<ISO>" }`) de forma atómica: a `….tmp` y `renameSync`. Error de `fs` → `FILE_ACCESS_DENIED`.
5. Devolver `{ restarting: true }` y, **después** de responder (`setImmediate`), llamar a `restartApp()` = `app.relaunch(); app.quit()`. Con `app.quit()` (no `app.exit()`) se emite `will-quit` y la conexión se cierra limpiamente (SQLite hace *checkpoint* del WAL). Si ya hay un reinicio en marcha, una segunda llamada devuelve `RESTORE_ALREADY_PENDING` (código propio, sin `details`) sin hacer nada.

**Al arrancar** (paso **0** nuevo de `startStorage`, tras borrar `.partial` y **antes** del paso 2; sin conexión abierta):

1. Si existe `sona.db.restore-pending`: leerlo y **borrarlo antes de nada** (se intenta una sola vez: nunca un bucle de reinicios). Si no se puede borrar → no se restaura, se registra y se sigue (resultado `failed`, código del error).
2. Marcador ilegible o `version` desconocida → `failed` (`INVALID_MARKER`).
3. Resolver el `id` (D4) y repetir la validación del paso 2 de arriba (la copia ha podido cambiar). Si falla → `failed`.
4. **Copia de la BD actual a `backups/previous/`** (si existe `sona.db`): `openDatabase`, `ensureFreeSpace`, `createBackup({ dir: previous/ })` (VACUUM INTO + validación) y cerrar. Lee a través del WAL, así que guarda hasta el último cambio. Si falla → `failed` y **no se toca nada** (la usuaria sigue con su BD; si de verdad está dañada, el arranque normal lo detectará y ofrecerá el diálogo de la ADR 0013).
5. Copiar la copia elegida a `sona.db.restoring`. Si falla → borrar el `.restoring`, `failed`, nada tocado.
6. Borrar `sona.db-wal` y `sona.db-shm` si existen (tras el cierre limpio no suelen existir; su contenido ya está en la copia del paso 4) y `renameSync('sona.db.restoring', 'sona.db')`, que en Windows sustituye el fichero de forma atómica. **El WAL se borra antes**: un WAL viejo junto a otra BD es peligroso. Si el renombrado falla → borrar el `.restoring`, `failed` (la BD anterior sigue en su sitio y, en todo caso, validada en `previous/`).
7. Seguir con el arranque normal con `restored: true` (si la copia es de un esquema anterior se migra sin hacer otra copia, ADR 0013 D1) y sin copia periódica.

`startStorage` devuelve el resultado en el almacén (`StorageReady` y `StorageFailed`):
`pendingRestore: { status: 'restored'; backupCreatedAt: Date } | { status: 'failed'; code: string } | null`.

En `index.ts`, en `whenReady`, **antes** de crear la ventana (y tras el bucle de la ADR 0013 D5 si la BD falló):
- `restored` → diálogo nativo `info` con `storage.restoreDone.*`, botón Aceptar.
- `failed` → diálogo nativo `warning` con `storage.restoreFailed.*` y el código técnico, botón Aceptar.

| Clave (`main`) | `es` | `en-GB` |
|---|---|---|
| `storage.restoreDone.message` | Se ha restaurado la copia del {{date}}. | The backup from {{date}} has been restored. |
| `storage.restoreDone.detail` | Tu base de datos anterior se ha guardado en la carpeta de copias (backups\previous). | Your previous database has been kept in the backups folder (backups\previous). |
| `storage.restoreFailed.message` | No se ha podido restaurar la copia. | The backup couldn't be restored. |
| `storage.restoreFailed.detail` | Sona sigue con la base de datos que tenías; no se ha cambiado nada. | Sona is still using the database you had; nothing has been changed. |
| `storage.button.ok` | Aceptar | OK |

**Si falla a mitad:** antes del paso 6 no se ha tocado `sona.db`; después del 6 ya está la copia elegida. En ningún punto existe solo una BD sin copia validada. Si la app se cierra de golpe durante el paso 4 o 5, el siguiente arranque borra los `.partial`/`.restoring` y arranca con la BD de siempre (el marcador ya se borró en el paso 1).

**En `npm run dev`** el reinicio puede no volver a conectar con el servidor de Vite (lo gestiona electron-vite): se prueba en `npm run preview` y en la app empaquetada. `back` lo comprueba y, si en `dev` no funciona, basta con anotarlo.

### D4. Identificador de copia y seguridad del canal

- El renderer **nunca** envía ni recibe rutas. Cada copia tiene un `id` opaco: `"<tipo>/<nombre del fichero>"` (p. ej. `periodic/sona-20261207-091500-v0.4.0-0003_x.db`).
- `main` resuelve el `id` **comparándolo por igualdad** con la lista que acaba de leer de las tres carpetas (`resolveBackupId(userDataDir, id): BackupInfo | null`). Nunca hace `join` con texto recibido. Esquema de entrada: `z.strictObject({ id: z.string().min(1).max(200) })`.
- `backups:openFolder` abre **solo** `userData/backups` (la crea si no existe) con `shell.openPath`, que devuelve `''` si va bien o el texto del error. No recibe argumentos.
- Ningún mensaje de error ni registro lleva rutas (`safeErrorMessage`, ADR 0013).
- El remitente se comprueba como en el resto de canales (ADR 0008 D4, ADR 0010).

### D5. Contrato IPC (`src/shared/`, coordinado entre `back` y `front`)

Esquemas en `src/shared/backups/schema.ts`; canales en `channels.ts` y `contract.ts` (ADR 0008 D2):

```ts
export const BackupKindSchema = z.enum(['periodic', 'migration', 'previous'])

export const BackupEntrySchema = z.object({
  id: z.string(),                 // opaco: '<kind>/<fileName>'
  kind: BackupKindSchema,
  createdAt: z.iso.datetime(),    // UTC, del nombre del fichero
  appVersion: z.string(),         // versión de Sona que la hizo
  schemaTag: z.string(),          // tag de la última migración aplicada
  sizeBytes: z.number().int().nonnegative(),
  restorable: z.boolean()         // false si el tag no es de esta app (esquema más nuevo o desconocido)
})

export const BackupListSchema = z.object({
  backups: z.array(BackupEntrySchema) // de la más reciente a la más antigua, los tres tipos juntos
})
```

| Canal | Entrada | Salida | Errores |
|---|---|---|---|
| `backups:list` | `z.void()` | `BackupList` | `FILE_ACCESS_DENIED` |
| `backups:restore` | `{ id }` | `{ restarting: true }` (`z.object({ restarting: z.literal(true) })`) | `NOT_FOUND`, `BACKUP_INVALID`, `BACKUP_NEWER_VERSION`, `DISK_FULL`, `FILE_ACCESS_DENIED`, `RESTORE_ALREADY_PENDING` |
| `backups:openFolder` | `z.void()` | `z.null()` | `OPEN_FOLDER_FAILED` |

`window.sona.backups.list()`, `.restore({ id })`, `.openFolder()`. Sin eventos.

Códigos nuevos en `IPC_ERROR_CODES` (los "de ficheros" que la ADR 0008 dejó para el primer canal que los usara):
- `BACKUP_INVALID`: la copia no abre, no es SQLite, no pasa `quick_check` o no tiene tabla de migraciones.
- `BACKUP_NEWER_VERSION`: la copia es de una versión más nueva de Sona.
- `DISK_FULL`: con `details: { requiredMb: number }` en `IpcErrorDetailsMap`.
- `FILE_ACCESS_DENIED`: `EACCES`, `EPERM`, `EBUSY` u otro error de `fs` al leer la carpeta o escribir el marcador.
- `OPEN_FOLDER_FAILED`: `shell.openPath` devuelve un error.
- `RESTORE_ALREADY_PENDING`: ya se aceptó una restauración en esta sesión y el reinicio está programado (precisado al implementar, en lugar de reutilizar `CONFLICT`, que es del control de revisiones).

`restorable` se calcula **por el nombre** (el *tag* está en el *journal* de la app); la validación de verdad es la del paso 2 de D3. Un *tag* `unknown` (BD sin migraciones) no es restaurable.

Organización en `main` (orientativa): `src/main/db/backupCatalog.ts` (listar los tres tipos, `resolveBackupId`, `restorable`), `src/main/db/periodicBackup.ts` (D1), `src/main/db/pendingRestore.ts` (marcador y paso 0), `src/main/ipc/handlers/backups.ts` con dependencias inyectadas (`userDataDir`, `migrationsFolder`, `restartApp`, `openPath`) para testearlo sin Electron.

### D6. Pantalla en Ajustes (`front`)

- Sección nueva **`backups`** en `SETTINGS_SECTIONS` (precisa la ADR 0015 D3, mapa de rutas), antes de `about`: `#/settings/backups`, título "Copias de seguridad".
- Lista de copias (de `backups:list`), más reciente primero, con: **fecha** local (`Intl.DateTimeFormat`, `dateStyle: 'medium'`, `timeStyle: 'short'`), **tipo** ("Semanal" para `periodic`, "Antes de actualizar" para `migration`, "Guardada aparte" para `previous`), **versión de Sona** y **tamaño** (`Intl.NumberFormat`, unidad `megabyte`). El *tag* no se muestra (dato técnico).
- Botón **«Restaurar…»** por copia, con nombre accesible que incluya la fecha ("Restaurar la copia del 7 dic 2026, 10:15"). Si `restorable` es `false`, desactivado con el motivo visible ("De una versión más nueva de Sona").
- **Confirmación** (diálogo de alerta de la ADR 0014, foco inicial en **Cancelar**, porque es destructivo): «¿Restaurar la copia del {fecha}?» — «Sona se reiniciará. Se perderán los cambios posteriores a esa fecha, pero tu base de datos actual se guardará aparte en la carpeta de copias, por si la necesitas.» Botones **Restaurar y reiniciar · Cancelar**.
- Tras `ok`: mensaje "Reiniciando Sona…" en una región `aria-live` y no hacer nada más (la app se cierra). Errores por código con texto propio de `front` (ADR 0008 D7).
- Botón **«Abrir la carpeta de copias»** (`backups:openFolder`).
- Estado vacío: "Aún no hay copias. Sona hace una copia cada semana al abrirse y otra antes de cada actualización."
- Texto de ayuda breve: "Se guardan las 3 copias semanales y las 3 de actualización más recientes. Las guardadas aparte no se borran nunca."
- Antes de llamar a `restore`, `front` se asegura de que no hay guardados pendientes (cuando exista el autoguardado del editor) y **no** bloquea `beforeunload`, que cancelaría el `app.quit()`.
- Accesibilidad según `docs/accesibilidad.md` (lista semántica o tabla con cabeceras, foco al volver del diálogo, mensajes de error asociados).

---

## Consecuencias

**Positivas**
- Una BD dañada fuera de las actualizaciones se puede recuperar con como mucho ~1 semana de pérdida, desde el mismo diálogo de fallo que ya existe.
- Restaurar a petición reutiliza el camino de la ADR 0013 (sin conexión, antes de abrir), con una copia validada de la BD actual siempre antes de sustituirla: se puede deshacer restaurando la copia "Guardada aparte".
- El renderer no maneja rutas.

**Negativas / costes**
- Una vez por semana el arranque tarda algo más (`quick_check` + `VACUUM INTO`).
- Hasta 6 copias rotadas más las de `previous/`, que crecen con cada restauración y nunca se borran solas (se pueden borrar a mano desde la carpeta).
- Paso nuevo en el arranque y un marcador que mantener.

**Riesgos**

| Riesgo | Mitigación |
|---|---|
| Bucle de reinicios por un marcador que siempre falla | El marcador se borra antes de intentar nada; si no se puede borrar, no se restaura. |
| La copia periódica de una BD dañada empuja fuera a las buenas | `quick_check` antes; si falla, ni copia ni rotación. |
| Restaurar una copia de un esquema más nuevo | Se rechaza al pedirlo y al arrancar (`BACKUP_NEWER_VERSION`). |
| `beforeunload` cancela el `app.quit()` del reinicio | `front` no lo bloquea durante la restauración. |
| Reinicio en `npm run dev` | Se prueba en `preview`/empaquetada (D3). |

---

## Respuestas de la autora (2026-12-07)

1. Cada 7 días, se conservan 3.
2. Restaurar reinicia Sona en el momento.
3. Las copias «Guardadas aparte» (`previous/`) se muestran en Ajustes y se pueden restaurar.
4. El diálogo nativo tras el reinicio se muestra siempre, también si todo fue bien.

## Preguntas para la autora (respondidas arriba)

1. **Frecuencia y número de las copias periódicas.** Recomendado: **cada 7 días, se conservan 3** (unas 3 semanas). Alternativa: 4 o 5 para cubrir un mes o más, a cambio de más disco.
2. **Restaurar desde Ajustes reinicia Sona en el momento** (recomendado) o se aplica la próxima vez que la abras (más simple, pero lo que hagas entretanto se pierde).
3. **¿Mostrar en Ajustes también las copias "Guardadas aparte"** (`previous/`: la BD que había antes de restaurar y las de una BD anterior) **y poder restaurarlas?** Recomendado: **sí**, es la forma de deshacer una restauración.
4. **Aviso tras reiniciar:** diálogo nativo "Se ha restaurado la copia del…" (recomendado) o nada si fue bien (solo aviso si falló).

---

## Fuentes (consultadas el 2026-12-07)

- Electron, `app.relaunch`, `app.quit`, `app.exit` (`relaunch` no sale; hay que llamar a `quit`/`exit`; `exit` no emite `will-quit`): https://www.electronjs.org/docs/latest/api/app
- Electron, *relauncher* (espera a que termine el proceso padre antes de lanzar el nuevo): https://github.com/electron/electron/blob/main/shell/browser/relauncher.h
- Electron, `shell.openPath` (devuelve una promesa con el texto del error o `''`): https://www.electronjs.org/docs/latest/api/shell
- SQLite, `VACUUM INTO` (instantánea consistente; el fichero destino no debe existir; con `synchronous` NORMAL o FULL se hace `fsync` al terminar): https://www.sqlite.org/lang_vacuum.html#vacuuminto
- ADR 0008 (contrato IPC), 0013 (copias y fallos de la BD), 0014 (diálogos y accesibilidad), 0015 (secciones de Ajustes).
