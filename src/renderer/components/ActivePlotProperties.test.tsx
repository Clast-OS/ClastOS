// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getPlotRegistration } from '../plots'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'
import { defaultWorkspaceState, type Workspace } from '../stores/workspaceState'
import { useWorkspaceStore } from '../stores/workspaceStore'
import ActivePlotProperties from './ActivePlotProperties'

vi.mock('../plots', () => ({ getPlotRegistration: vi.fn() }))
const mockGetPlotRegistration = getPlotRegistration as unknown as {
  mockReset: () => void
  mockReturnValue: (value: unknown) => void
}

afterEach(() => {
  document.body.innerHTML = ''
  useWorkspaceStore.setState(defaultWorkspaceState())
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
  mockGetPlotRegistration.mockReset()
})

describe('ActivePlotProperties', () => {
  it('renders the active plot properties panel from the workspace tab', async () => {
    mockGetPlotRegistration.mockReturnValue({ propertiesComponent: ({ documentId }: { documentId: string }) => <div>Props:{documentId}</div> } as never)
    const workspace: Workspace = { ...defaultWorkspaceState().workspaces[0], layout: { global: {}, borders: [], layout: { type: 'row', children: [{ type: 'tabset', active: true, selected: 0, children: [{ type: 'tab', id: 'plot-1', component: 'crossplot' }] }] } } }
    useWorkspaceStore.setState({ ...defaultWorkspaceState(), workspaces: [workspace] })
    usePlotInstanceStore.setState({ hasHydrated: true, instances: { 'plot-1': { documentId: 'plot-1', type: 'crossplot', config: { chartId: 'chart-1' }, mountedAt: 1 } } })
    const host = document.createElement('div')
    const root = createRoot(host)
    await act(async () => root.render(<ActivePlotProperties />))
    expect(host.textContent).toContain('Props:plot-1')
    await act(async () => root.unmount())
  })

  it('passes layout config to properties when a plot instance is not initialized', async () => {
    mockGetPlotRegistration.mockReturnValue({ propertiesComponent: ({ config }: { config: { wellName?: string } }) => <div>Coverage:{config.wellName}</div> } as never)
    const workspace: Workspace = {
      ...defaultWorkspaceState().workspaces[0],
      layout: {
        global: {}, borders: [],
        layout: {
          type: 'row',
          children: [{
            type: 'tabset', active: true, selected: 0,
            children: [{ type: 'tab', id: 'coverage-1', component: 'data_coverage', config: { wellId: 'well-1', wellName: 'Well 1' } }],
          }],
        },
      },
    }
    useWorkspaceStore.setState({ ...defaultWorkspaceState(), workspaces: [workspace] })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => root.render(<ActivePlotProperties />))
    expect(host.textContent).toContain('Coverage:Well 1')
    await act(async () => root.unmount())
  })
})
