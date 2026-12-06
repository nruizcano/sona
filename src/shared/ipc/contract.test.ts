import * as z from 'zod'
import { describe, expect, it } from 'vitest'
import type { Appearance } from '../ui/appearance'
import type { IpcEventPayload, IpcInput, IpcOutput } from './api'
import { ALL_IPC_CHANNELS, ALL_IPC_EVENTS, type IpcChannel, type IpcEvent } from './channels'
import { ipcContract, ipcEvents } from './contract'
import { IPC_ERROR_CODES, isIpcErrorCode } from './errors'

/**
 * Ejemplos válidos e inválidos de cada canal (ADR 0008 D8). El tipo obliga a
 * añadir ejemplos al crear un canal nuevo. Los inválidos son `unknown`: es lo
 * que podría llegar de un renderer con un bug.
 */
interface ChannelFixtures<C extends IpcChannel> {
  validInputs: IpcInput<C>[]
  invalidInputs: unknown[]
  validOutputs: IpcOutput<C>[]
  invalidOutputs: unknown[]
}

const DEFAULT_APPEARANCE_EXAMPLE: Appearance = {
  theme: 'system',
  contrast: 'system',
  textSize: '100',
  textWeight: 'normal',
  font: 'segoe',
  controlSize: 'normal',
  motion: 'system'
}

const HIGH_CONTRAST_EXAMPLE: Appearance = {
  theme: 'dark',
  contrast: 'high',
  textSize: '175',
  textWeight: 'bold',
  font: 'atkinson',
  controlSize: 'large',
  motion: 'reduce'
}

const fixtures: { [C in IpcChannel]: ChannelFixtures<C> } = {
  'app:getVersion': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'x', 1],
    validOutputs: ['0.1.0', '1.2.3-beta.1'],
    invalidOutputs: [undefined, null, 1, { version: '0.1.0' }]
  },
  'i18n:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'es', 1],
    validOutputs: [
      {
        localePreference: 'system',
        effectiveLocale: 'es',
        systemLanguages: ['es-ES', 'en-GB', 'de-DE'],
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      {
        localePreference: 'en-GB',
        effectiveLocale: 'en-GB',
        systemLanguages: [],
        noteNaming: 'letters',
        chordNaming: 'latin'
      }
    ],
    invalidOutputs: [
      undefined,
      'es',
      // El idioma efectivo nunca es 'system'.
      {
        localePreference: 'system',
        effectiveLocale: 'system',
        systemLanguages: [],
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      // Falta systemLanguages.
      {
        localePreference: 'es',
        effectiveLocale: 'es',
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      {
        localePreference: 'en',
        effectiveLocale: 'en-GB',
        systemLanguages: [],
        noteNaming: 'solfege',
        chordNaming: 'american'
      }
    ]
  },
  'i18n:setSettings': {
    validInputs: [
      {},
      { localePreference: 'system' },
      { localePreference: 'en-GB' },
      { noteNaming: 'letters' },
      { localePreference: 'es', noteNaming: 'solfege', chordNaming: 'latin' }
    ],
    invalidInputs: [
      undefined,
      null,
      'en-GB',
      { localePreference: 'en' },
      { localePreference: 'en-US' },
      { localePreference: 'de' },
      { noteNaming: 'german' },
      { chordNaming: 'roman' },
      // Solo main decide el idioma efectivo: el renderer no puede fijarlo.
      { effectiveLocale: 'es' },
      { systemLanguages: ['es-ES'] }
    ],
    validOutputs: [
      {
        localePreference: 'es',
        effectiveLocale: 'es',
        systemLanguages: ['en-US'],
        noteNaming: 'solfege',
        chordNaming: 'american'
      }
    ],
    invalidOutputs: [undefined, {}, { localePreference: 'es' }]
  },
  'appearance:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'dark', 1],
    validOutputs: [DEFAULT_APPEARANCE_EXAMPLE, HIGH_CONTRAST_EXAMPLE],
    invalidOutputs: [
      undefined,
      'dark',
      {},
      { ...DEFAULT_APPEARANCE_EXAMPLE, textSize: 150 },
      { ...DEFAULT_APPEARANCE_EXAMPLE, textSize: '110' },
      { ...DEFAULT_APPEARANCE_EXAMPLE, theme: 'auto' },
      { ...DEFAULT_APPEARANCE_EXAMPLE, font: 'opendyslexic' }
    ]
  },
  'appearance:setSettings': {
    validInputs: [
      {},
      { theme: 'dark' },
      { contrast: 'high', motion: 'reduce' },
      { textSize: '200', textWeight: 'bold', font: 'lexend', controlSize: 'large' },
      DEFAULT_APPEARANCE_EXAMPLE
    ],
    invalidInputs: [
      undefined,
      null,
      'dark',
      { theme: 'Dark' },
      { textSize: 150 },
      { textSize: '90' },
      { textWeight: 'light' },
      { font: 'opendyslexic' },
      { controlSize: 'huge' },
      { motion: 'off' },
      { contrast: 'more' },
      { theme: 'dark', extra: true }
    ],
    validOutputs: [HIGH_CONTRAST_EXAMPLE],
    invalidOutputs: [undefined, {}, { theme: 'dark' }]
  }
}

/** Ejemplos de eventos válidos e inválidos (ADR 0008 D8). */
const eventFixtures: { [E in IpcEvent]: { valid: IpcEventPayload<E>[]; invalid: unknown[] } } = {
  'appearance:settingsChanged': {
    valid: [DEFAULT_APPEARANCE_EXAMPLE, HIGH_CONTRAST_EXAMPLE],
    invalid: [undefined, {}, { theme: 'dark' }, { ...HIGH_CONTRAST_EXAMPLE, motion: 'none' }]
  }
}

const channels = Object.keys(ipcContract) as IpcChannel[]

describe('contrato IPC', () => {
  it('channels.ts y contract.ts declaran los mismos canales y eventos', () => {
    expect([...channels].sort()).toEqual([...ALL_IPC_CHANNELS].sort())
    expect(Object.keys(ipcEvents).sort()).toEqual([...ALL_IPC_EVENTS].sort())
  })

  it('los códigos de error no se repiten', () => {
    expect(new Set(IPC_ERROR_CODES).size).toBe(IPC_ERROR_CODES.length)
  })

  it.each(channels)('%s declara solo errores de dominio conocidos', (channel) => {
    const errors: readonly string[] = ipcContract[channel].errors
    for (const code of errors) {
      expect(isIpcErrorCode(code)).toBe(true)
      // Los genéricos los añade dispatch: no se declaran.
      expect(['INVALID_INPUT', 'INTERNAL']).not.toContain(code)
    }
  })

  it.each(channels)('%s recibe nada o un objeto estricto', (channel) => {
    const input: z.ZodType = ipcContract[channel].input
    const isVoid = input instanceof z.ZodVoid
    const isStrictObject =
      input instanceof z.ZodObject && input._zod.def.catchall instanceof z.ZodNever
    expect(isVoid || isStrictObject).toBe(true)
  })

  describe.each(channels)('%s', (channel) => {
    const spec = ipcContract[channel]
    const examples = fixtures[channel]

    it('acepta las entradas válidas, que sobreviven a structuredClone', () => {
      for (const input of examples.validInputs) {
        expect(spec.input.safeParse(input).success).toBe(true)
        expect(structuredClone(input)).toEqual(input)
      }
    })

    it('rechaza las entradas inválidas', () => {
      for (const input of examples.invalidInputs) {
        expect(spec.input.safeParse(input).success).toBe(false)
      }
    })

    it('acepta las salidas válidas, que sobreviven a structuredClone', () => {
      for (const output of examples.validOutputs) {
        expect(spec.output.safeParse(output).success).toBe(true)
        expect(structuredClone(output)).toEqual(output)
      }
    })

    it('rechaza las salidas inválidas', () => {
      for (const output of examples.invalidOutputs) {
        expect(spec.output.safeParse(output).success).toBe(false)
      }
    })
  })

  describe.each(Object.keys(ipcEvents) as IpcEvent[])('evento %s', (event) => {
    const spec = ipcEvents[event]
    const examples = eventFixtures[event]

    it('acepta los payloads válidos, que sobreviven a structuredClone', () => {
      for (const payload of examples.valid) {
        expect(spec.payload.safeParse(payload).success).toBe(true)
        expect(structuredClone(payload)).toEqual(payload)
      }
    })

    it('rechaza los payloads inválidos', () => {
      for (const payload of examples.invalid) {
        expect(spec.payload.safeParse(payload).success).toBe(false)
      }
    })
  })
})
