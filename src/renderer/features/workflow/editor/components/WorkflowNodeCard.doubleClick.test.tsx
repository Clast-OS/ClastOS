// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlowProvider, type NodeProps } from '@xyflow/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useWorkflowStore } from '../../store'
import { WorkflowNodeCard } from './WorkflowNodeCard'

const onDoubleClick = vi.hoisted(() => vi.fn())

vi.mock('../nodes', () => ({
  getDefaultNodeConfig: () => ({}),
  getNodeByType: () => ({
    type: 'acoustic_format',
    displayName: 'Acoustic Formatter',
    description: '',
    icon: () => null,
    category: 'Computation',
    kind: 'compute',
    color: '#000000',
    inputs: [],
    outputs: [],
    defaultConfig: {},
    configFields: [],
    inputBindings: {},
    customization: { config: true, inputBinding: false, outputNaming: false },
    defaultCanvasTemplate: null,
    onDoubleClick,
  }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('WorkflowNodeCard double-click', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    onDoubleClick.mockClear()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null, focusRequest: null })
  })

  it('hands the node and a workflow lookup to the registration', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Acoustic')
    const nodeId = store.addNode(workflowId, 'acoustic_format', { x: 0, y: 0 }, { channel: '' })

    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(
        <ReactFlowProvider>
          <WorkflowNodeCard
            {...({
              id: nodeId,
              data: { workflowId, nodeId, nodeType: 'acoustic_format', status: 'idle', executionMode: 'eager', widthPx: 240 },
              isConnectable: true,
            } as unknown as NodeProps)}
          />
        </ReactFlowProvider>,
      )
    })

    await act(async () => {
      host.querySelector('div')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })

    expect(onDoubleClick).toHaveBeenCalledTimes(1)
    const context = onDoubleClick.mock.calls[0][0]
    expect(context).toMatchObject({ workflowId, nodeId, config: { channel: '' } })
    expect(context.getWorkflow()?.id).toBe(workflowId)

    await act(async () => {
      root.unmount()
    })
  })
})
