import { afterEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../shared/stores/appStore'
import { usePropertiesStore } from './propertiesStore'

afterEach(() => {
  useAppStore.setState({
    agentPanelOpen: false,
    rightDockView: 'properties',
    agentThreadId: null,
    agentThreadTitle: '',
  })
  usePropertiesStore.setState({ context: null })
})

describe('propertiesStore dock coordination', () => {
  it('switches the right dock back to properties when a selection is made', () => {
    useAppStore.setState({ agentPanelOpen: true, rightDockView: 'agent' })

    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId: 'wf-1', nodeId: 'node-1' })

    expect(useAppStore.getState().rightDockView).toBe('properties')
    expect(usePropertiesStore.getState().context).toEqual({
      type: 'workflow_node',
      workflowId: 'wf-1',
      nodeId: 'node-1',
    })
  })

  it('returns to the live agent session before closing it', () => {
    useAppStore.setState({ agentPanelOpen: true, rightDockView: 'properties' })

    useAppStore.getState().toggleAgentPanelOpen()
    expect(useAppStore.getState().agentPanelOpen).toBe(true)
    expect(useAppStore.getState().rightDockView).toBe('agent')

    useAppStore.getState().toggleAgentPanelOpen()
    expect(useAppStore.getState().agentPanelOpen).toBe(false)
  })
})
