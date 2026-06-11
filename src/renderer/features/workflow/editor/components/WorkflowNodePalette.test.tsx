// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNodePaletteStore } from '../nodePaletteStore'
import { WorkflowNodePalette } from './WorkflowNodePalette'

vi.mock('../../../user-nodes/api', () => ({
  listUserNodes: vi.fn(async () => []),
}))

vi.mock('../nodes', () => ({
  getNodesByCategory: () => ({
    Source: [{
      type: 'scope',
      displayName: 'Scope (Oracle)',
      icon: () => <span />,
      color: '#1E3A5F',
      category: 'Source',
    }],
    Computation: [{
      type: 'vshale',
      displayName: 'VShale from Gamma Ray',
      icon: () => <span />,
      color: '#1A3A2A',
      category: 'Computation',
    }],
  }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('WorkflowNodePalette', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    useNodePaletteStore.setState({
      assignments: {},
      collapsedCategories: {},
      customCategories: [],
    })
  })

  it('collapses and expands palette categories', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    await act(async () => {
      root.render(<WorkflowNodePalette workflowId={null} />)
    })

    expect(host.textContent).toContain('Scope (Oracle)')

    const collapseSource = host.querySelector('button[aria-label="Collapse Source nodes"]')
    await act(async () => {
      collapseSource?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(host.textContent).not.toContain('Scope (Oracle)')
    expect(host.textContent).toContain('VShale from Gamma Ray')

    const expandSource = host.querySelector('button[aria-label="Expand Source nodes"]')
    await act(async () => {
      expandSource?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(host.textContent).toContain('Scope (Oracle)')

    await act(async () => {
      root.unmount()
    })
  })
})
