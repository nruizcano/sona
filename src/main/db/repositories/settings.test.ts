import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseConnection } from '../client'
import { settings } from '../schema'
import { openTestDatabase } from '../testDatabase'
import { createSqliteSettingsStore, insertMissingSettings } from './settings'

let connection: DatabaseConnection
beforeEach(() => {
  connection = openTestDatabase()
})
afterEach(() => {
  connection.close()
})

describe('createSqliteSettingsStore', () => {
  it('sin valores devuelve undefined', () => {
    expect(createSqliteSettingsStore(connection.db).get('ui.locale')).toBeUndefined()
  })

  it('guarda varias claves, las sobrescribe y otra instancia las lee', () => {
    const store = createSqliteSettingsStore(connection.db)
    store.set({ 'ui.locale': 'en-GB', 'music.noteNaming': 'letters' })
    store.set({ 'ui.locale': 'es' })
    const other = createSqliteSettingsStore(connection.db)
    expect(other.get('ui.locale')).toBe('es')
    expect(other.get('music.noteNaming')).toBe('letters')
    expect(connection.db.select().from(settings).all()).toHaveLength(2)
  })

  it('set vacío no hace nada', () => {
    const store = createSqliteSettingsStore(connection.db)
    expect(() => store.set({})).not.toThrow()
  })

  it('remove borra las claves indicadas e ignora las que no existen', () => {
    const store = createSqliteSettingsStore(connection.db)
    store.set({ a: '1', b: '2', c: '3' })
    store.remove(['a', 'c', 'nope'])
    store.remove([])
    expect(store.get('a')).toBeUndefined()
    expect(store.get('b')).toBe('2')
    expect(store.get('c')).toBeUndefined()
  })

  it('todas o ninguna: si una fila falla, no se guarda ninguna', () => {
    const store = createSqliteSettingsStore(connection.db)
    store.set({ a: '1' })
    // NOT NULL en `value`: el segundo valor hace fallar la sentencia entera.
    expect(() => store.set({ a: '2', b: null as unknown as string })).toThrow()
    expect(store.get('a')).toBe('1')
    expect(store.get('b')).toBeUndefined()
  })
})

describe('insertMissingSettings', () => {
  it('añade las claves que faltan sin pisar las que existen', () => {
    const store = createSqliteSettingsStore(connection.db)
    store.set({ 'ui.locale': 'es' })
    const added = insertMissingSettings(connection.db, {
      'ui.locale': 'en-GB',
      'music.noteNaming': 'letters'
    })
    expect(added).toBe(1)
    expect(store.get('ui.locale')).toBe('es')
    expect(store.get('music.noteNaming')).toBe('letters')
    expect(insertMissingSettings(connection.db, {})).toBe(0)
  })
})
