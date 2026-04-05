import { useCallback, useEffect, useMemo, type DragEvent as ReactDragEvent } from 'react'
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useShallow } from 'zustand/react/shallow'
import { usePlotInstance } from '../hooks/usePlotInstance'
import type { PlotComponentProps } from '../plots/types'
import { useWorkflowStore } from '../stores/workflowStore'
import { validateConnection } from '../workflow/connectionValidator'
import { WorkflowNodeCard } from '../workflow/components/WorkflowNodeCard'
import { WorkflowNodePalette } from '../workflow/components/WorkflowNodePalette'
import { WorkflowToolbar } from '../workflow/components/WorkflowToolbar'
import type { NodeExecutionMode, NodeStatus } from '../workflow/types'

type WorkflowFlowNodeData = Record<string, unknown> & {
  workflowId: string
  nodeId: string
  nodeType: string
  status: NodeStatus
  executionMode: NodeExecutionMode
}

const nodeTypes = {
  workflowNode: WorkflowNodeCard,
}

export default function WorkflowView(props: PlotComponentProps) {
  const { workflows, activeWorkflowId, createWorkflow, setActiveWorkflow, addNode, addEdge: storeAddEdge, removeEdge, updateNodePosition } = useWorkflowStore(useShallow((state) => ({
    workflows: state.workflows,
    activeWorkflowId: state.activeWorkflowId,
    createWorkflow: state.createWorkflow,
    setActiveWorkflow: state.setActiveWorkflow,
    addNode: state.addNode,
    addEdge: state.addEdge,
    removeEdge: state.removeEdge,
    updateNodePosition: state.updateNodePosition,
  })))
  usePlotInstance(props, 'workflow')

  useEffect(() => {
    if (workflows.length === 0) {
      setActiveWorkflow(createWorkflow('Workflow 1'))
      return
    }
    if (!activeWorkflowId) setActiveWorkflow(workflows[0].id)
  }, [activeWorkflowId, createWorkflow, setActiveWorkflow, workflows])

  const workflow = useMemo(() => workflows.find((entry) => entry.id === activeWorkflowId), [activeWorkflowId, workflows])
  const rfNodes = useMemo<Node<WorkflowFlowNodeData>[]>(() => (workflow?.nodes ?? []).map((node) => ({
    id: node.id,
    type: 'workflowNode',
    position: node.position,
    data: {
      workflowId: activeWorkflowId ?? '',
      nodeId: node.id,
      nodeType: node.type,
      status: node.status,
      executionMode: node.executionMode,
    },
    draggable: true,
  })), [activeWorkflowId, workflow?.nodes])
  const rfEdges = useMemo<Edge[]>(() => (workflow?.edges ?? []).map((edge) => ({
    id: edge.id,
    source: edge.sourceNodeId,
    sourceHandle: edge.sourcePortId,
    target: edge.targetNodeId,
    targetHandle: edge.targetPortId,
    type: 'smoothstep',
    style: { stroke: '#3B82F6', strokeWidth: 2 },
  })), [workflow?.edges])
  const [nodes, setNodes, onNodesChange] = useNodesState(rfNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(rfEdges)

  useEffect(() => {
    setNodes(rfNodes)
    setEdges(rfEdges)
  }, [rfEdges, rfNodes, setEdges, setNodes])

  const onNodeDragStop = useCallback((_event: unknown, node: Node) => {
    if (!activeWorkflowId) return
    updateNodePosition(activeWorkflowId, node.id, node.position)
  }, [activeWorkflowId, updateNodePosition])

  const onConnect = useCallback((connection: Connection) => {
    if (!activeWorkflowId || !connection.source || !connection.target) return
    const sourceNode = workflow?.nodes.find((node) => node.id === connection.source)
    const targetNode = workflow?.nodes.find((node) => node.id === connection.target)
    if (!sourceNode || !targetNode) return
    const validation = validateConnection(sourceNode.type, connection.sourceHandle ?? '', targetNode.type, connection.targetHandle ?? '')
    if (!validation.valid) return console.warn('[workflow] Invalid connection:', validation.reason)
    const edgeId = storeAddEdge(activeWorkflowId, { sourceNodeId: connection.source, sourcePortId: connection.sourceHandle ?? '', targetNodeId: connection.target, targetPortId: connection.targetHandle ?? '' })
    setEdges((current) => addEdge({ ...connection, id: edgeId, type: 'smoothstep', style: { stroke: '#3B82F6', strokeWidth: 2 } }, current))
  }, [activeWorkflowId, setEdges, storeAddEdge, workflow?.nodes])

  const onEdgesDelete = useCallback((deletedEdges: Edge[]) => {
    if (!activeWorkflowId) return
    deletedEdges.forEach((edge) => removeEdge(activeWorkflowId, edge.id))
  }, [activeWorkflowId, removeEdge])

  const onDrop = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!activeWorkflowId) return
    const plotType = event.dataTransfer.getData('workflow-node-type')
    if (!plotType) return
    const bounds = event.currentTarget.getBoundingClientRect()
    addNode(activeWorkflowId, plotType, { x: event.clientX - bounds.left - 100, y: event.clientY - bounds.top - 40 })
  }, [activeWorkflowId, addNode])

  const onDragOver = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }, [])

  return (
    <div className="flex h-full w-full flex-col bg-[#0D1117]">
      <WorkflowToolbar workflowId={activeWorkflowId} />
      <div className="flex flex-1 overflow-hidden">
        <WorkflowNodePalette workflowId={activeWorkflowId} />
        <div className="flex-1">
          <ReactFlow nodes={nodes} edges={edges} onDrop={onDrop} onConnect={onConnect} onDragOver={onDragOver} onEdgesDelete={onEdgesDelete} onEdgesChange={onEdgesChange} onNodesChange={onNodesChange} onNodeDragStop={onNodeDragStop} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
            <Background variant={BackgroundVariant.Dots} color="#1E2530" gap={24} size={1} />
            <Controls style={{ background: '#161B22', border: '1px solid #1E2530' }} />
            <MiniMap style={{ background: '#0D1117', border: '1px solid #1E2530' }} nodeColor="#1E2530" />
          </ReactFlow>
        </div>
      </div>
    </div>
  )
}
