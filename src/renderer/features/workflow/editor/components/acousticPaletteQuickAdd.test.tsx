// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useNodePaletteStore } from '../nodePaletteStore'
import { useWorkflowStore } from '../../store'
import { getNodeByType } from '../nodes'
import { WorkflowNodePalette } from './WorkflowNodePalette'

vi.mock('../../../user-nodes/api', () => ({
  listUserNodes: vi.fn(async () => []),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/**
 * Regression guard for the acoustic palette entries.
 *
 * The earlier palette test mocks `../nodes`, so it cannot catch a registration
 * that never reaches the palette. This one uses the real registry.
 */
describe('acoustic palette quick-add', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    useNodePaletteStore.setState({ assignments: {}, collapsedCategories: {}, customCategories: [] })
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  })

  it.each([
    ['Acoustic Formatter', 'acoustic_format'],
    ['Sonic STC', 'acoustic_stc'],
  ])('double-clicking %s adds a %s node', async (label, type) => {
    expect(getNodeByType(type)).toBeTruthy()

    const workflowId = useWorkflowStore.getState().createWorkflow('Acoustic')
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<WorkflowNodePalette workflowId={workflowId} />)
    })

    const item = [...host.querySelectorAll('div')].find(
      (element) => element.textContent === label,
    )
    expect(item, `${label} should be listed in the palette`).toBeTruthy()

    await act(async () => {
      item?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })

    const nodes = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes ?? []
    expect(nodes.map((node) => node.type)).toContain(type)

    await act(async () => {
      root.unmount()
    })
  })
})
