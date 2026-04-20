import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectProfile, listModels, listProfilesWithSecrets } from './api'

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

  it('falls back to the legacy GET models route on method errors', async () => {
    const calls: Array<{ url: string; method: string }> = []
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 62134, agentGetSecret: async () => 'saved-key' } },
      configurable: true,
    })
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = String(init?.method || 'GET')
      calls.push({ url, method })
      if (method === 'POST') return new Response('Method Not Allowed', { status: 405 })
      return new Response('{"models":[{"id":"openai/gpt-4.1","name":"GPT-4.1"}]}', { status: 200 })
    }) as typeof fetch
    const models = await listModels('profile-1')
    expect(calls.length).toBe(2)
    expect(calls[0]?.method).toBe('POST')
    expect(calls[1]?.method).toBe('GET')
    expect(calls[1]?.url).toContain('/agent/models?profile_id=profile-1')
    expect(models[0]?.id).toBe('openai/gpt-4.1')
  })

  it('hydrates profiles with secret presence from Electron storage', async () => {
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 62134, agentGetSecret: async (id: string) => id === 'profile-1' ? 'saved-key' : null } },
      configurable: true,
    })
    globalThis.fetch = (async () =>
      new Response('{"profiles":[{"id":"profile-1","name":"A","provider_kind":"openrouter","auth_mode":"api_key","base_url":"","model":"m","stability":"GA","is_default":true,"has_secret":false},{"id":"profile-2","name":"B","provider_kind":"ollama","auth_mode":"api_key","base_url":"","model":"m","stability":"GA","is_default":false,"has_secret":false}]}', { status: 200 })
    ) as typeof fetch
    const profiles = await listProfilesWithSecrets()
    expect(profiles[0]?.has_secret).toBe(true)
    expect(profiles[1]?.has_secret).toBe(false)
  })
})
