// Configuración de drizzle-kit (ADR 0009 D5): solo genera las migraciones SQL
// a partir del esquema (`npm run db:generate`); no se conecta a ninguna BD.
// Las migraciones se versionan y la app las aplica al arrancar.
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/main/db/schema.ts',
  out: './src/main/db/migrations'
})
