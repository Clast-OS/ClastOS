import { afterEach, describe, expect, it } from 'vitest'
import { getLocalServerStatus, startLocalServer, stopLocalServer } from './api'

const originalWindow = globalThis.window
const originalFetch = globalThis.fetch

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
  globalThis.fetch = originalFetch
})

const mockWindow = () => {
  Object.defineProperty(globalThis, 'window', {
    value: { electronAPI: { getBackendPort: async () => 62134 } },
    configurable: true,
  })
}

describe('local server api', () => {
  it('reads local server status for a profile', async () => {
    mockWindow()
    let url = ''
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      url = String(input)
      return new Response('{"running":true,"auto_start":true,"port":8080,"pid":7}', { status: 200 })
    }) as typeof fetch
    const status = await getLocalServerStatus('profile-1')
    expect(url).toContain('/agent/profiles/profile-1/local-server/status')
    expect(status.running).toBe(true)
    expect(status.port).toBe(8080)
  })

  it('starts and stops the local server', async () => {
    mockWindow()
    const urls: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input))
      if (String(input).endsWith('/stop')) return new Response('{"stopped":true}', { status: 200 })
      return new Response('{"started":true,"running":true,"auto_start":true,"port":8080,"pid":7}', { status: 200 })
    }) as typeof fetch
    const started = await startLocalServer('profile-1')
    const stopped = await stopLocalServer('profile-1')
    expect(urls[0]).toContain('/local-server/start')
    expect(urls[1]).toContain('/local-server/stop')
    expect(started.running).toBe(true)
    expect(stopped.stopped).toBe(true)
  })
})
