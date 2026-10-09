import { afterEach, describe, expect, it, vi } from 'vitest'
import { preferredBackendPort } from './backendPortUtils'
import { createBackendManager } from './backendManager'
import { startBackendProcess } from './backendManagerStart'
import { EventEmitter } from 'events'

vi.mock('./backendManagerStart', () => ({ startBackendProcess: vi.fn() }))
vi.mock('./backendManagerRestart', () => ({ restartBackendProcess: vi.fn() }))

const OLD_ENV = process.env.CLASTOS_PORT

afterEach(() => {
  vi.clearAllMocks()
  if (OLD_ENV === undefined) delete process.env.CLASTOS_PORT
  else process.env.CLASTOS_PORT = OLD_ENV
})

describe('preferredBackendPort', () => {
  it('returns undefined when unset', () => {
    delete process.env.CLASTOS_PORT
    expect(preferredBackendPort()).toBeUndefined()
  })

  it('parses a valid port', () => {
    process.env.CLASTOS_PORT = '48127'
    expect(preferredBackendPort()).toBe(48127)
  })

  it('rejects garbage without breaking boot', () => {
    for (const bad of ['abc', '0', '65536', '-1', '12.5', '']) {
      process.env.CLASTOS_PORT = bad
      expect(preferredBackendPort()).toBeUndefined()
    }
  })
})

describe('CLASTOS_PORT wiring', () => {
  const proc = () => Object.assign(new EventEmitter(), { kill: vi.fn() })

  it('passes the env port to backend start', async () => {
    process.env.CLASTOS_PORT = '48127'
    vi.mocked(startBackendProcess).mockResolvedValueOnce({ port: 48127, process: proc() as never })
    const manager = createBackendManager('python', 'backend', { get: vi.fn(), set: vi.fn(), delete: vi.fn() })
    await manager.start()
    expect(startBackendProcess).toHaveBeenCalledWith('python', 'backend', 48127)
    expect(manager.getPort()).toBe(48127)
  })

  it('lets an explicit port win over the environment', async () => {
    process.env.CLASTOS_PORT = '48127'
    vi.mocked(startBackendProcess).mockResolvedValueOnce({ port: 50000, process: proc() as never })
    const manager = createBackendManager('python', 'backend', { get: vi.fn(), set: vi.fn(), delete: vi.fn() })
    await manager.start(50000)
    expect(startBackendProcess).toHaveBeenCalledWith('python', 'backend', 50000)
  })
})
