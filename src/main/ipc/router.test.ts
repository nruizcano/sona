import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { ALL_IPC_CHANNELS } from '@shared/ipc/channels'
import type { IpcHandlers, IpcLogger } from './dispatch'
import { registerIpcHandlers } from './router'
import { failingHandlers } from './testHandlers'

type Listener = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown

function fakeIpcMain(): { ipcMain: Pick<IpcMain, 'handle'>; listeners: Map<string, Listener> } {
  const listeners = new Map<string, Listener>()
  const ipcMain: Pick<IpcMain, 'handle'> = {
    handle: (channel, listener) => {
      if (listeners.has(channel)) throw new Error(`canal repetido: ${channel}`)
      listeners.set(channel, listener as Listener)
    }
  }
  return { ipcMain, listeners }
}

function eventFrom(url: string): IpcMainInvokeEvent {
  return { senderFrame: { url } } as unknown as IpcMainInvokeEvent
}

const APP_URL = 'app://sona/index.html'
const isTrusted = (frame: IpcMainInvokeEvent['senderFrame']): boolean => frame?.url === APP_URL
const silentLogger: IpcLogger = { warn: vi.fn(), error: vi.fn() }

describe('registerIpcHandlers', () => {
  it('registra exactamente los canales del contrato', () => {
    const { ipcMain, listeners } = fakeIpcMain()
    const handlers: IpcHandlers = failingHandlers({ 'app:getVersion': () => '1.0.0' })
    registerIpcHandlers(ipcMain, handlers, isTrusted, { validateOutput: true })
    expect([...listeners.keys()].sort()).toEqual([...ALL_IPC_CHANNELS].sort())
  })

  it('despacha las peticiones de la app y devuelve el sobre', async () => {
    const { ipcMain, listeners } = fakeIpcMain()
    registerIpcHandlers(ipcMain, failingHandlers({ 'app:getVersion': () => '1.0.0' }), isTrusted, {
      validateOutput: true
    })
    const listener = listeners.get('app:getVersion')
    await expect(listener?.(eventFrom(APP_URL))).resolves.toEqual({ ok: true, value: '1.0.0' })
    // Los argumentos llegan a dispatch tal cual (y se validan allí).
    await expect(listener?.(eventFrom(APP_URL), 'x')).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' }
    })
  })

  it('rechaza un remitente no fiable sin llamar al handler', () => {
    const { ipcMain, listeners } = fakeIpcMain()
    const handler = vi.fn(() => '1.0.0')
    registerIpcHandlers(ipcMain, failingHandlers({ 'app:getVersion': handler }), isTrusted, {
      validateOutput: true,
      logger: silentLogger
    })
    const listener = listeners.get('app:getVersion')
    expect(() => listener?.(eventFrom('https://example.com/'))).toThrow(/remitente no autorizado/)
    expect(() => listener?.({ senderFrame: null } as unknown as IpcMainInvokeEvent)).toThrow()
    expect(handler).not.toHaveBeenCalled()
    expect(silentLogger.warn).toHaveBeenCalled()
  })
})
