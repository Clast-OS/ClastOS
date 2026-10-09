// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import WorkflowProperties from './WorkflowProperties'
import { usePropertiesStore } from '../../../stores/propertiesStore'
import { useWorkflowStore } from '../store'
import { useProjectStore } from '../../../shared/stores/projectStore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function renderQc(method: string) {
  useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  usePropertiesStore.setState({ context: null })
  useProjectStore.setState({ wells: [] })
  const state = useWorkflowStore.getState()
  const workflowId = state.createWorkflow('Workflow')
  const nodeId = state.addNode(workflowId, 'ml_qc_audit', { x: 0, y: 0 })
  state.updateNodeConfig(workflowId, nodeId, { ...state.getNode(workflowId, nodeId)?.config, outlierMethod: method })
  usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.appendChild(host)
  act(() => root.render(<WorkflowProperties />))
  return { host, workflowId, nodeId, root }
}

describe('WorkflowProperties QC method-specific thresholds', () => {
  it('shows only the z-score threshold for the z-score method', () => {
    const { host, root } = renderQc('zscore')
    expect(host.textContent).toContain('Z-score threshold')
    expect(host.textContent).not.toContain('MAD threshold')
    expect(host.textContent).not.toContain('IQR fence width')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows only the MAD threshold for the MAD method', () => {
    const { host, root } = renderQc('mad')
    expect(host.textContent).toContain('MAD threshold')
    expect(host.textContent).not.toContain('Z-score threshold')
    expect(host.textContent).not.toContain('IQR fence width')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows only the IQR fence width for the IQR method', () => {
    const { host, root } = renderQc('iqr')
    expect(host.textContent).toContain('IQR fence width')
    expect(host.textContent).not.toContain('Z-score threshold')
    expect(host.textContent).not.toContain('MAD threshold')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})