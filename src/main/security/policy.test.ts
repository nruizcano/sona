import { describe, expect, it } from 'vitest'
import { isAppUrl, isPermissionGranted, isSafeExternalUrl } from './policy'

const DEV_ENTRY = 'http://localhost:5173/'
const PROD_ENTRY = 'file:///C:/Program%20Files/Sona/resources/app.asar/out/renderer/index.html'

describe('isAppUrl', () => {
  it('en desarrollo acepta solo el origen del servidor de Vite', () => {
    expect(isAppUrl('http://localhost:5173/index.html#/song/1', DEV_ENTRY)).toBe(true)
    expect(isAppUrl('http://localhost:5174/', DEV_ENTRY)).toBe(false)
    expect(isAppUrl('https://example.com/', DEV_ENTRY)).toBe(false)
  })

  it('empaquetada acepta solo el index.html de la app', () => {
    expect(isAppUrl(PROD_ENTRY, PROD_ENTRY)).toBe(true)
    expect(isAppUrl(`${PROD_ENTRY}#/editor`, PROD_ENTRY)).toBe(true)
    expect(isAppUrl(PROD_ENTRY.replace('file:///C:', 'file:///c:'), PROD_ENTRY)).toBe(true)
    expect(isAppUrl('file:///C:/Users/x/Downloads/evil.html', PROD_ENTRY)).toBe(false)
    expect(isAppUrl('http://localhost:5173/', PROD_ENTRY)).toBe(false)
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
      expect(isPermissionGranted(permission, 'https://example.com/', DEV_ENTRY)).toBe(false)
      expect(isPermissionGranted(permission, undefined, DEV_ENTRY)).toBe(false)
    }
  })

  it('deniega cualquier otro permiso', () => {
    for (const permission of ['media', 'geolocation', 'notifications', 'clipboard-read']) {
      expect(isPermissionGranted(permission, 'http://localhost:5173/', DEV_ENTRY)).toBe(false)
    }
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
