import { describe, expect, it } from 'vitest'
import { GRANTED_PERMISSIONS, isAppUrl, isPermissionGranted, isSafeExternalUrl } from './policy'

const DEV_ENTRY = 'http://localhost:5173/'
const PROD_ENTRY = 'app://sona/index.html'
const FILE_INDEX = 'file:///C:/Program%20Files/Sona/resources/app.asar/out/renderer/index.html'

describe('isAppUrl', () => {
  it('en desarrollo acepta solo el origen del servidor de Vite', () => {
    expect(isAppUrl('http://localhost:5173/index.html#/song/1', DEV_ENTRY)).toBe(true)
    expect(isAppUrl('http://localhost:5174/', DEV_ENTRY)).toBe(false)
    expect(isAppUrl('https://example.com/', DEV_ENTRY)).toBe(false)
  })

  it('empaquetada acepta solo el protocolo app:// con el host de la app', () => {
    expect(isAppUrl(PROD_ENTRY, PROD_ENTRY)).toBe(true)
    expect(isAppUrl('app://sona/', PROD_ENTRY)).toBe(true)
    expect(isAppUrl(`${PROD_ENTRY}#/editor`, PROD_ENTRY)).toBe(true)
    expect(isAppUrl('app://sona/assets/index.js', PROD_ENTRY)).toBe(true)
    expect(isAppUrl('app://otro/', PROD_ENTRY)).toBe(false)
    expect(isAppUrl('app://sona.evil/index.html', PROD_ENTRY)).toBe(false)
    expect(isAppUrl('app://evil.sona/index.html', PROD_ENTRY)).toBe(false)
    expect(isAppUrl('http://localhost:5173/', PROD_ENTRY)).toBe(false)
  })

  it('nunca considera de la app una URL file://', () => {
    expect(isAppUrl(FILE_INDEX, PROD_ENTRY)).toBe(false)
    expect(isAppUrl('file:///C:/Users/x/Downloads/evil.html', PROD_ENTRY)).toBe(false)
    expect(isAppUrl(FILE_INDEX, FILE_INDEX)).toBe(false)
    expect(isAppUrl(FILE_INDEX, DEV_ENTRY)).toBe(false)
  })

  it('en desarrollo no acepta app://', () => {
    expect(isAppUrl(PROD_ENTRY, DEV_ENTRY)).toBe(false)
  })

  it('rechaza URLs vacías o mal formadas', () => {
    expect(isAppUrl(undefined, DEV_ENTRY)).toBe(false)
    expect(isAppUrl('', DEV_ENTRY)).toBe(false)
    expect(isAppUrl('no es una url', DEV_ENTRY)).toBe(false)
  })
})

describe('isPermissionGranted', () => {
  it('concede Web MIDI solo a la propia app', () => {
    for (const permission of ['midi', 'midiSysex']) {
      expect(isPermissionGranted(permission, 'http://localhost:5173/', DEV_ENTRY)).toBe(true)
      expect(isPermissionGranted(permission, PROD_ENTRY, PROD_ENTRY)).toBe(true)
      expect(isPermissionGranted(permission, 'app://sona/', PROD_ENTRY)).toBe(true)
      expect(isPermissionGranted(permission, FILE_INDEX, PROD_ENTRY)).toBe(false)
      expect(isPermissionGranted(permission, 'app://sona.evil/', PROD_ENTRY)).toBe(false)
      expect(isPermissionGranted(permission, 'https://example.com/', DEV_ENTRY)).toBe(false)
      expect(isPermissionGranted(permission, undefined, DEV_ENTRY)).toBe(false)
    }
  })

  it('deniega cualquier otro permiso', () => {
    for (const permission of ['media', 'geolocation', 'notifications', 'clipboard-read']) {
      expect(isPermissionGranted(permission, 'http://localhost:5173/', DEV_ENTRY)).toBe(false)
      expect(isPermissionGranted(permission, PROD_ENTRY, PROD_ENTRY)).toBe(false)
    }
  })

  it('concede exactamente midi y midiSysex (ADR 0010 D7)', () => {
    expect([...GRANTED_PERMISSIONS].sort()).toEqual(['midi', 'midiSysex'])
  })
})

describe('isSafeExternalUrl', () => {
  it('solo permite https', () => {
    expect(isSafeExternalUrl('https://musicbrainz.org/')).toBe(true)
    expect(isSafeExternalUrl('http://example.com/')).toBe(false)
    expect(isSafeExternalUrl('file:///C:/Windows/system32/calc.exe')).toBe(false)
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
  })
})
