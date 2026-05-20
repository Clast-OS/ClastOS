import { afterEach, describe, expect, it, vi } from 'vitest'
import { connectProfile, listModels, listProfilesWithSecrets, startChat } from './api'
import type { UIStateSnapshot } from './context/types'

const originalWindow = globalThis.window
const originalFetch = globalThis.fetch

afterEach(() => {
  Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true })
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('agent api', () => {
  it('posts the atomic UI snapshot with the chat request', async () => {
    let url = ''
    let body = ''
    Object.defineProperty(globalThis, 'window', {
      value: { electronAPI: { getBackendPort: async () => 62134, agentGetSecret: async () => 'saved-key' } },
      configurable: true,
    })
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input)
      body = String(init?.body || '')
      return new Response('{"thread_id":"thread-1","status":"started"}', { status: 200 })
    }) as typeof fetch
    const snapshot: UIStateSnapshot = {
      snapshot_version: 1,
      snapshot_id: 'snap-1',
      created_at: '2026-05-18T00:00:00Z',
      source: 'send_atomic',
      project_context: { project_id: 'project-1', active_project_name: 'Demo', working_directory: '/tmp/demo', unit_system: 'ft', active_view: 'wellCanvas' },
      active_hierarchy: { well_id: 'well-1', well_name: 'CRAIGS', dataset_id: null, selected_zone_id: null, selected_curve_id: 'curve-1', selected_curve_name: 'GR', selected_workflow_node_id: null, canvas_id: 'canvas-1' },
      viewport_state: { active_canvas_id: 'canvas-1', visible_curve_ids: ['curve-1'], track_scales: {}, depth_range: { top: 1000, base: 1100, unit: 'ft' } },
      selection_context: { active_workflow_id: null, selected_node_id: null, properties_type: 'curve', properties_target_id: 'curve-1', selected_depth_range: { top: null, base: null, unit: null, source: null } },
      app_lifecycle: { is_dirty: true, pending_edits_exist: true },
    }
    await startChat('profile-1', 'hi', undefined, snapshot)
    expect(url).toContain('/agent/chat')
    expect(body).toContain('"ui_snapshot"')
    expect(body).toContain('"snapshot_id":"snap-1"')
  })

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
