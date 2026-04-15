import { describe, expect, it } from 'vitest'
import { fetchBackend } from './fetchBackend'

describe('fetchBackend', () => {
  it('adds the json content type for string request bodies', async () => {
    const originalWindow = globalThis.window
    const originalFetch = globalThis.fetch
    let requestInit: RequestInit | undefined
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 56706 } },
      configurable: true,
    })
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestInit = init
      return new Response('{}', { status: 200 })
    }) as typeof fetch
    try {
      await fetchBackend('/zones/datasets', { method: 'POST', body: JSON.stringify({ name: 'Zonation' }) }, 1)
      expect(new Headers(requestInit?.headers).get('Content-Type')).toBe('application/json')
    } finally {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
      globalThis.fetch = originalFetch
    }
  })
})
