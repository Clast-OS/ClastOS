// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from './projectStore'

const originalFetch = globalThis.fetch
const originalElectronApi = (window as any).electronAPI

describe('projectStore.refreshProjectBrowser', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch
    ;(window as any).electronAPI = originalElectronApi
    useProjectStore.setState({
      activeProject: null,
      currentProject: null,
      currentProjectPath: null,
      isProjectOpen: false,
      wells: [],
      workflows: [],
    })
  })

  it('hydrates the active project id from the wells refresh payload', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      project_id: 'project-1',
      wells: [{ well_id: 'well-1', well_name: 'Well-A', datasets: [] }],
      workflows: [{ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved', created_at: '2026-05-14T00:00:00' }],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch
    ;(window as any).electronAPI = {
      getBackendPort: async () => 8000,
    }
    const loaded = vi.fn()
    window.addEventListener('clastos:well-loaded', loaded)
    useProjectStore.setState({ currentProjectPath: '/tmp/demo-project' })
    await useProjectStore.getState().refreshProjectBrowser()
    expect(useProjectStore.getState().activeProject?.project_id).toBe('project-1')
    expect(useProjectStore.getState().activeProject?.location).toBe('/tmp/demo-project')
    expect(useProjectStore.getState().wells.length).toBe(1)
    expect(useProjectStore.getState().workflows[0]?.workflow_id).toBe('wf-1')
    expect(loaded).toHaveBeenCalledOnce()
    window.removeEventListener('clastos:well-loaded', loaded)
  })

  it('can refresh project browser state without invalidating the canvas', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      project_id: 'project-1',
      wells: [{ well_id: 'well-1', well_name: 'Well-A', datasets: [] }],
      workflows: [],
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch
    ;(window as any).electronAPI = {
      getBackendPort: async () => 8000,
    }
    const loaded = vi.fn()
    const refreshed = vi.fn()
    window.addEventListener('clastos:well-loaded', loaded)
    window.addEventListener('clastos:project-browser-refreshed', refreshed)
    await useProjectStore.getState().refreshProjectBrowser({ invalidateCanvas: false })
    expect(refreshed).toHaveBeenCalledOnce()
    expect(loaded).not.toHaveBeenCalled()
    window.removeEventListener('clastos:well-loaded', loaded)
    window.removeEventListener('clastos:project-browser-refreshed', refreshed)
  })
})
