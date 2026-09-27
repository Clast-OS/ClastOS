// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { defaultWorkspaceState } from '../stores/workspaceState'

vi.mock('./ProjectBrowser', () => ({ default: () => <div>Explorer Panel</div> }))
vi.mock('../features/wellCanvas/ZoneCreator/ZonesTabPanel', () => ({ ZonesTabPanel: () => <div>Zones Panel</div> }))
vi.mock('../features/inventory-intent/IntentTabPanel', () => ({ default: () => <div>Inventory Panel</div> }))
vi.mock('../features/workflow/editor/components/WorkflowNodePalette', () => ({ WorkflowNodePalette: ({ workflowId }: { workflowId: string | null }) => <div>Palette:{workflowId ?? 'none'}</div> }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ''
  useWorkspaceStore.setState(defaultWorkspaceState())
  usePlotInstanceStore.setState({ hasHydrated: true, instances: {} })
})

describe('ProjectBrowserDock', () => {
  it('shows the workflow palette in its own tab beside explorer', async () => {
    useWorkspaceStore.setState({
      ...defaultWorkspaceState(),
      workspaces: [{ ...defaultWorkspaceState().workspaces[0], layout: { global: {}, borders: [], layout: { type: 'row', children: [{ type: 'tabset', active: true, selected: 0, children: [{ type: 'tab', id: 'wf-1', component: 'workflow' }] }] } } }],
    })
    usePlotInstanceStore.setState({ hasHydrated: true, instances: { 'wf-1': { documentId: 'wf-1', type: 'workflow', config: { workflowId: 'flow-1' }, mountedAt: 1 } } })
    const { default: ProjectBrowserDock } = await import('./ProjectBrowserDock')
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => { root.render(<ProjectBrowserDock width={220} collapsed={false} onToggle={() => {}} onResize={() => {}} />) })
    expect(host.textContent).toContain('Explorer Panel')
    const palette = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Palette'))
    await act(async () => palette?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent).toContain('Palette:flow-1')
    await act(async () => root.unmount())
  })

  it('shows the inventory intent tab beside the other project browser tabs', async () => {
    const { default: ProjectBrowserDock } = await import('./ProjectBrowserDock')
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    await act(async () => { root.render(<ProjectBrowserDock width={220} collapsed={false} onToggle={() => {}} onResize={() => {}} />) })
    const tab = Array.from(host.querySelectorAll('button')).find((item) => item.textContent?.includes('Inventory'))
    expect(tab).toBeDefined()
    await act(async () => tab?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent).toContain('Inventory Panel')
    expect(host.textContent).not.toContain('Explorer Panel')
    await act(async () => root.unmount())
  })
})
