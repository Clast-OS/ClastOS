import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectProfile, listModels } from './api'

const originalWindow = globalThis.window
const originalFetch = globalThis.fetch

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('agent api', () => {
  it('reuses the saved secret when testing a profile', async () => {
    let body = ''
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 62134, agentGetSecret: async () => 'saved-key' } },
      configurable: true,
    })
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = String(init?.body || '')
      return new Response('{"status":"connected"}', { status: 200 })
    }) as typeof fetch
    await connectProfile('profile-1')
    expect(body).toContain('"api_key":"saved-key"')
  })

  it('posts the saved secret when loading models', async () => {
    let url = ''
    let body = ''
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 62134, agentGetSecret: async () => 'saved-key' } },
      configurable: true,
    })
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input)
      body = String(init?.body || '')
      return new Response('{"models":[{"id":"gpt-4.1","name":"gpt-4.1"}]}', { status: 200 })
    }) as typeof fetch
    const models = await listModels('profile-1')
    expect(url).toContain('/agent/models')
    expect(body).toContain('"api_key":"saved-key"')
    expect(models[0]?.id).toBe('gpt-4.1')
  })
})
