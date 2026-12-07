import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BackupEntrySchema } from '@shared/backups/schema'
import {
  backupFileName,
  BACKUPS_DIR_NAME,
  DAMAGED_DIR_NAME,
  PERIODIC_DIR_NAME,
  PREVIOUS_DIR_NAME
} from './backup'
import {
  appMigrationTags,
  isRestorableTag,
  listCatalog,
  resolveBackupId,
  toBackupEntry,
  validateBackupFile
} from './backupCatalog'
import { openDatabase } from './client'
import { MIGRATIONS_TABLE } from './migrator'
import { openMigratedDatabase, SOURCE_MIGRATIONS_FOLDER } from './testDatabase'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sona-catalog-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const backups = (): string => join(dir, BACKUPS_DIR_NAME)
const sub = (name: string): string => join(backups(), name)

function put(folder: string, fileName: string, content = 'x'): string {
  mkdirSync(folder, { recursive: true })
  const path = join(folder, fileName)
  writeFileSync(path, content)
  return path
}

/** Una copia de verdad (BD migrada) en `path`. */
function realBackup(path: string, futureMigration = false): string {
  mkdirSync(join(path, '..'), { recursive: true })
  const connection = openMigratedDatabase(path)
  if (futureMigration) {
    connection.sqlite
      .prepare(`INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`)
      .run('futura', Number.MAX_SAFE_INTEGER)
  }
  connection.close()
  return path
}

const d = (day: number): Date => new Date(Date.UTC(2026, 11, day, 9, 0, 0))

describe('listCatalog (ADR 0017 D2 y D5)', () => {
  it('lista los tres tipos juntos, más reciente primero, con id opaco y tamaño', () => {
    const migration = backupFileName(d(1), '0.1.0', '0000_init')
    const periodic = backupFileName(d(5), '0.2.0', '0000_init')
    const previous = backupFileName(d(3), '0.1.0', '0000_init')
    put(backups(), migration, 'abc')
    put(sub(PERIODIC_DIR_NAME), periodic, 'abcde')
    put(sub(PREVIOUS_DIR_NAME), previous, '')

    expect(
      listCatalog(dir).map(({ id, kind, sizeBytes, appVersion }) => ({
        id,
        kind,
        sizeBytes,
        appVersion
      }))
    ).toEqual([
      { id: `periodic/${periodic}`, kind: 'periodic', sizeBytes: 5, appVersion: '0.2.0' },
      { id: `previous/${previous}`, kind: 'previous', sizeBytes: 0, appVersion: '0.1.0' },
      { id: `migration/${migration}`, kind: 'migration', sizeBytes: 3, appVersion: '0.1.0' }
    ])
  })

  it('no lista damaged/, ficheros ajenos ni .partial', () => {
    const name = backupFileName(d(1), '0.1.0', '0000_init')
    put(sub(DAMAGED_DIR_NAME), name)
    put(sub(DAMAGED_DIR_NAME), 'sona-20261201-090000.db')
    put(backups(), 'mia.db')
    put(backups(), `${name}.partial`)
    put(sub(PERIODIC_DIR_NAME), 'notas.txt')
    expect(listCatalog(dir)).toEqual([])
  })

  it('sin carpeta de copias devuelve una lista vacía', () => {
    expect(listCatalog(dir)).toEqual([])
  })

  it('en previous/ quita del tag el sufijo -2 de freeName (pero no del id)', () => {
    const base = backupFileName(d(2), '0.1.0', '0000_init')
    const second = base.replace(/\.db$/, '-2.db')
    put(sub(PREVIOUS_DIR_NAME), base)
    put(sub(PREVIOUS_DIR_NAME), second)
    const listed = listCatalog(dir)
    expect(listed.map((b) => b.migrationTag)).toEqual(['0000_init', '0000_init'])
    expect(listed.map((b) => b.id).sort()).toEqual(
      [`previous/${base}`, `previous/${second}`].sort()
    )
  })

  it('si una carpeta existe pero no se puede leer, lanza el error de fs', () => {
    mkdirSync(backups(), { recursive: true })
    writeFileSync(sub(PERIODIC_DIR_NAME), 'no es una carpeta')
    expect(() => listCatalog(dir)).toThrow(expect.objectContaining({ code: 'ENOTDIR' }))
  })
})

describe('resolveBackupId (ADR 0017 D4)', () => {
  const name = backupFileName(d(1), '0.1.0', '0000_init')

  beforeEach(() => {
    put(sub(PERIODIC_DIR_NAME), name)
    put(sub(DAMAGED_DIR_NAME), name)
    put(dir, 'sona.db')
  })

  it('devuelve la copia cuyo id coincide exactamente', () => {
    const found = resolveBackupId(dir, `periodic/${name}`)
    expect(found?.path).toBe(join(sub(PERIODIC_DIR_NAME), name))
  })

  // Funciones: `dir` solo existe dentro de cada test.
  it.each<[string, () => string]>([
    ['un id que no está en la lista', () => `migration/${name}`],
    ['un tipo que no existe', () => `damaged/${name}`],
    ['solo el nombre', () => name],
    ['con ..', () => `periodic/../../sona.db`],
    ['con .. hacia damaged', () => `periodic/../${DAMAGED_DIR_NAME}/${name}`],
    ['con barra invertida', () => `periodic\\${name}`],
    ['una ruta absoluta', () => join(sub(PERIODIC_DIR_NAME), name)],
    ['una ruta absoluta resuelta', () => resolve(dir, 'sona.db')],
    ['con espacios', () => ` periodic/${name}`],
    ['en mayúsculas', () => `PERIODIC/${name}`],
    ['vacío', () => '']
  ])('rechaza %s', (_label, id) => {
    expect(resolveBackupId(dir, id())).toBeNull()
  })
})

describe('restorable y toBackupEntry (ADR 0017 D5)', () => {
  const tags = appMigrationTags(SOURCE_MIGRATIONS_FOLDER)

  it('solo es restaurable un tag del journal de la app', () => {
    expect(tags.has('0000_init')).toBe(true)
    expect(isRestorableTag('0000_init', tags)).toBe(true)
    expect(isRestorableTag('0099_future', tags)).toBe(false)
    expect(isRestorableTag('unknown', tags)).toBe(false)
  })

  it('convierte una copia en una entrada del contrato, sin la ruta', () => {
    const name = backupFileName(d(7), '0.4.0', '0099_future')
    put(sub(PREVIOUS_DIR_NAME), name, '12345')
    const [backup] = listCatalog(dir)
    if (!backup) throw new Error('sin copia')
    const entry = toBackupEntry(backup, tags)
    expect(entry).toEqual({
      id: `previous/${name}`,
      kind: 'previous',
      createdAt: '2026-12-07T09:00:00.000Z',
      appVersion: '0.4.0',
      schemaTag: '0099_future',
      sizeBytes: 5,
      restorable: false
    })
    expect(BackupEntrySchema.safeParse(entry).success).toBe(true)
    expect(JSON.stringify(entry)).not.toContain(dir.replaceAll('\\', '\\\\'))
  })
})

describe('validateBackupFile (ADR 0017 D3 paso 2)', () => {
  it('una copia migrada de esta versión es válida, y no se modifica', () => {
    const path = realBackup(join(dir, 'ok.db'))
    expect(validateBackupFile(path, SOURCE_MIGRATIONS_FOLDER)).toBe('ok')
  })

  it('una copia de un esquema más nuevo: newer-version', () => {
    const path = realBackup(join(dir, 'newer.db'), true)
    expect(validateBackupFile(path, SOURCE_MIGRATIONS_FOLDER)).toBe('newer-version')
  })

  it('un fichero que no es SQLite: invalid', () => {
    const path = put(dir, 'texto.db', 'esto no es una base de datos SQLite '.repeat(50))
    expect(validateBackupFile(path, SOURCE_MIGRATIONS_FOLDER)).toBe('invalid')
  })

  it('un fichero vacío o que no existe: invalid', () => {
    expect(validateBackupFile(put(dir, 'vacio.db', ''), SOURCE_MIGRATIONS_FOLDER)).toBe('invalid')
    expect(validateBackupFile(join(dir, 'no-existe.db'), SOURCE_MIGRATIONS_FOLDER)).toBe('invalid')
  })

  it('una BD SQLite sin tabla de migraciones (o sin ninguna aplicada): invalid', () => {
    const path = join(dir, 'ajena.db')
    const other = openDatabase({ filePath: path })
    other.sqlite.exec('CREATE TABLE cosas (id integer primary key)')
    other.close()
    expect(validateBackupFile(path, SOURCE_MIGRATIONS_FOLDER)).toBe('invalid')

    const empty = join(dir, 'sin-migraciones.db')
    const conn = openDatabase({ filePath: empty })
    conn.sqlite.exec(
      `CREATE TABLE "${MIGRATIONS_TABLE}" (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`
    )
    conn.close()
    expect(validateBackupFile(empty, SOURCE_MIGRATIONS_FOLDER)).toBe('invalid')
  })

  it('si quick_check no da ok: invalid (y cierra la conexión)', () => {
    const path = realBackup(join(dir, 'ok.db'))
    let closed = false
    const result = validateBackupFile(path, SOURCE_MIGRATIONS_FOLDER, () => ({
      sqlite: {
        exec: () => undefined,
        prepare: () => ({
          get: () => undefined,
          all: () => [{ quick_check: '*** in database main ***' }],
          run: () => ({ changes: 0 })
        })
      },
      close: () => {
        closed = true
      }
    }))
    expect(result).toBe('invalid')
    expect(closed).toBe(true)
  })

  it('si no se pueden leer las migraciones de la app, lanza (fallo de la app, no de la copia)', () => {
    const path = realBackup(join(dir, 'ok.db'))
    expect(() => validateBackupFile(path, join(dir, 'no-hay-migraciones'))).toThrow()
  })
})
