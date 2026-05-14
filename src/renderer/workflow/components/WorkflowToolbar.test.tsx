// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { WorkflowToolbar } from './WorkflowToolbar'

let saveWorkflowDocumentImpl = async <T,>(workflow: T) => workflow

vi.mock('../workflowLibrary', () => ({
  saveWorkflowDocument: (workflow: unknown) => saveWorkflowDocumentImpl(workflow),
}))

describe('WorkflowToolbar', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    saveWorkflowDocumentImpl = async <T,>(workflow: T) => workflow
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  })

  it('saves the current workflow and refreshes the project browser', async () => {
    const refreshProjectBrowser = vi.fn(async () => undefined)
    useProjectStore.setState({ refreshProjectBrowser })
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow A')
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = ReactDOMClient.createRoot(container)
    await act(async () => {
      root.render(<WorkflowToolbar workflowId={workflowId} />)
    })
    const button = Array.from(container.querySelectorAll('button')).find((item) => item.textContent?.includes('Save'))
    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
  })

  it('alerts when saving fails', async () => {
    const alertSpy = vi.fn()
    Object.defineProperty(window, 'alert', { value: alertSpy, configurable: true })
    saveWorkflowDocumentImpl = async () => { throw new Error('Save failed') }
    useProjectStore.setState({ refreshProjectBrowser: vi.fn(async () => undefined) })
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow A')
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = ReactDOMClient.createRoot(container)
    await act(async () => {
      root.render(<WorkflowToolbar workflowId={workflowId} />)
    })
    const button = Array.from(container.querySelectorAll('button')).find((item) => item.textContent?.includes('Save'))
    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(alertSpy).toHaveBeenCalledWith('Save failed')
  })
})
