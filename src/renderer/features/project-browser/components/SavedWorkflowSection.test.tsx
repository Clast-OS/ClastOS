// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import SavedWorkflowSection from './SavedWorkflowSection'

describe('SavedWorkflowSection', () => {
  it('renders saved workflows and opens on click', async () => {
    const onOpenWorkflow = vi.fn()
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
        />
      )
    })
    const item = Array.from(container.querySelectorAll('button')).find((node) => node.textContent?.includes('Workflow A'))
    await act(async () => {
      item?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(container.textContent).toContain('Workflows')
    expect(onOpenWorkflow).toHaveBeenCalledWith({ workflow_id: 'wf-1', name: 'Workflow A', status: 'saved' })
  })
})
