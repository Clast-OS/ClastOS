// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent } from '../../../../test-utils'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { WorkflowToolbar } from './WorkflowToolbar'

let saveWorkflowDocumentImpl = async <T,>(workflow: T) => workflow

vi.mock('../workflowLibrary', () => ({
  saveWorkflowDocument: (workflow: unknown) => saveWorkflowDocumentImpl(workflow),
}))

const renderToolbar = async (workflowId: string) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = ReactDOMClient.createRoot(container)
  await act(async () => {
    root.render(<WorkflowToolbar workflowId={workflowId} />)
  })
  return container
}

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
    const container = await renderToolbar(workflowId)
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
    const container = await renderToolbar(workflowId)
    const button = Array.from(container.querySelectorAll('button')).find((item) => item.textContent?.includes('Save'))
    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(alertSpy).toHaveBeenCalledWith('Save failed')
  })

  it('renames the workflow via the name input', async () => {
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow A')
    const container = await renderToolbar(workflowId)
    const input = container.querySelector('input[aria-label="Workflow name"]') as HTMLInputElement
    expect(input.value).toBe('Workflow A')
    fireEvent.change(input, { target: { value: 'My custom workflow' } })
    expect(useWorkflowStore.getState().getWorkflow(workflowId)?.name).toBe('My custom workflow')
  })

  it('falls back to a default name when the name input is cleared', async () => {
    const workflowId = useWorkflowStore.getState().createWorkflow('Workflow A')
    const container = await renderToolbar(workflowId)
    const input = container.querySelector('input[aria-label="Workflow name"]') as HTMLInputElement
    await act(async () => {
      fireEvent.change(input, { target: { value: '   ' } })
    })
    await act(async () => {
      input.dispatchEvent(new Event('focusout', { bubbles: true }))
    })
    expect(useWorkflowStore.getState().getWorkflow(workflowId)?.name).toBe('Untitled workflow')
  })
})
