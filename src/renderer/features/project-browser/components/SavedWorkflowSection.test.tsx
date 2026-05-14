// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import SavedWorkflowSection from './SavedWorkflowSection'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('SavedWorkflowSection', () => {
  it('renders saved workflows and opens on click', async () => {
    const onOpenWorkflow = vi.fn()
    const onWorkflowContextMenu = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = ReactDOMClient.createRoot(container)
    await act(async () => {
      root.render(
        <SavedWorkflowSection
          workflows={[{ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' }]}
          expanded
          selectedNode={null}
          onToggle={() => {}}
          onOpenWorkflow={onOpenWorkflow}
          onWorkflowContextMenu={onWorkflowContextMenu}
        />
      )
    })
    const item = Array.from(container.querySelectorAll('button')).find((node) => node.textContent?.includes('Workflow A'))
    await act(async () => {
      item?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    await act(async () => {
      item?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    })
    expect(container.textContent).toContain('Workflows')
    expect(onOpenWorkflow).toHaveBeenCalledWith({ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' })
    expect(onWorkflowContextMenu.mock.calls[0]?.[0]).toBeTruthy()
    expect(onWorkflowContextMenu.mock.calls[0]?.[1]).toEqual({ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' })
    expect(onWorkflowContextMenu.mock.calls[0]?.[2]).toBe('workflow-wf-1')
  })
})
