# Migraciones de la base de datos

Las genera drizzle-kit a partir de `src/main/db/schema.ts` y las aplica al arrancar el **migrador propio** de `src/main/db/migrator.ts` (ADR 0013 D2), no el `migrate()` de Drizzle. Antes de migrar una BD que ya tiene datos, la app hace una copia de seguridad en `userData/backups/` (ADR 0013 D1).

## Reglas

- **Se generan con `npm run db:generate`** (drizzle-kit). Las líneas `PRAGMA foreign_keys=OFF/ON` que mete drizzle-kit al reconstruir una tabla **se dejan como están**: dentro de la transacción no hacen nada, y el migrador ya desactiva las claves foráneas fuera de ella y comprueba `PRAGMA foreign_key_check` antes de confirmar.
- **Nunca se edita una migración ya fusionada en `develop`**: se crea otra. El migrador (como el de Drizzle 0.45) no compara *hashes*, así que el cambio no llegaría a las BD existentes. `npm run db:check` (`drizzle-kit check`, también en el CI) comprueba que las migraciones y los *snapshots* son coherentes.
- Las migraciones de datos o de reconstrucción escritas a mano van en ficheros `npm run db:generate -- --custom` y siguen los pasos 4–10 del [procedimiento de SQLite](https://www.sqlite.org/lang_altertable.html#otheralter). Los pasos 1–3 y 11–12 (claves foráneas, transacción y comprobación) los pone el migrador.
- Si una migración **debe** borrar o modificar filas (por ejemplo, eliminar una columna o una tabla), se declara en `EXPECTED_DATA_CHANGES` de `src/main/db/migrations.test.ts` con su motivo. Si crea una tabla, se añade su semilla en `SEED_AFTER` del mismo test.
- Si cambia `CURRENT_SCHEMA_VERSION` del `ScoreDocument` (ADR 0002), se añade una migración SQL vacía con `--custom` (comentario `-- ScoreDocument schemaVersion N`): así esa versión de la app también hace copia de seguridad antes de migrar los documentos.

## Qué se comprueba

- `migrations.test.ts`: cada migración real conserva los datos (filas y claves foráneas rellenas), con `foreign_key_check` vacío e `integrity_check = ok`.
- `migrator.test.ts`: con migraciones de ejemplo de `../__fixtures__/fk-rebuild/`, reconstruir una tabla padre con hijas en `CASCADE` y `SET NULL` no pierde filas; una fila huérfana deshace la migración; se detecta una BD de una versión más nueva; y el formato de `__drizzle_migrations` sigue siendo compatible con Drizzle.
