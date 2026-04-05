import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent } from 'react'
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
  canvasWidth: number
  workflowId: string
  nodeId: string
  nodeType: string
  status: NodeStatus
  executionMode: NodeExecutionMode
  widthPercent: number
}

const nodeTypes = {
  workflowNode: WorkflowNodeCard,
}

export default function WorkflowView(props: PlotComponentProps) {
  const flowRef = useRef<HTMLDivElement>(null)
  const pendingWorkflowIdRef = useRef<string | null>(null)
  const [canvasWidth, setCanvasWidth] = useState(1200)
  const { workflows, activeWorkflowId, createWorkflow, setActiveWorkflow, addNode, addEdge: storeAddEdge, removeEdge, removeNode, updateNodePosition } = useWorkflowStore(useShallow((state) => ({
    workflows: state.workflows,
    activeWorkflowId: state.activeWorkflowId,
    createWorkflow: state.createWorkflow,
    setActiveWorkflow: state.setActiveWorkflow,
    addNode: state.addNode,
    addEdge: state.addEdge,
    removeEdge: state.removeEdge,
    removeNode: state.removeNode,
    updateNodePosition: state.updateNodePosition,
  })))
  const { instance, updateInstance } = usePlotInstance(props, 'workflow')
  const instanceConfig = (instance?.config as { workflowId?: string } | undefined) ?? {}
  const instanceWorkflowId = typeof instanceConfig.workflowId === 'string' ? instanceConfig.workflowId : null

  useEffect(() => {
    if (!instance) return
    const selectedWorkflowId = pendingWorkflowIdRef.current ?? instanceWorkflowId
    const selectedWorkflow = selectedWorkflowId
      ? workflows.find((entry) => entry.id === selectedWorkflowId)
      : undefined
    if (selectedWorkflow) {
      pendingWorkflowIdRef.current = null
      if (activeWorkflowId !== selectedWorkflow.id) {
        setActiveWorkflow(selectedWorkflow.id)
      }
      return
    }
    if (pendingWorkflowIdRef.current) return
    const workflowId = createWorkflow('Workflow 1')
    pendingWorkflowIdRef.current = workflowId
    updateInstance({
      config: { ...instanceConfig, workflowId },
    })
    setActiveWorkflow(workflowId)
  }, [
    activeWorkflowId,
    createWorkflow,
    instance,
    instanceConfig,
    instanceWorkflowId,
    setActiveWorkflow,
    updateInstance,
    workflows,
  ])

  const workflow = useMemo(() => {
    const workflowId = pendingWorkflowIdRef.current ?? instanceWorkflowId ?? activeWorkflowId
    return workflowId ? workflows.find((entry) => entry.id === workflowId) : undefined
  }, [activeWorkflowId, instanceWorkflowId, workflows])
  const workflowId = workflow?.id ?? null
  useEffect(() => {
    if (!flowRef.current) return
    const element = flowRef.current
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      setCanvasWidth(entry.contentRect.width)
    })
    observer.observe(element)
    setCanvasWidth(element.getBoundingClientRect().width)
    return () => observer.disconnect()
  }, [])
  const rfNodes = useMemo<Node<WorkflowFlowNodeData>[]>(() => (workflow?.nodes ?? []).map((node) => ({
    id: node.id,
    type: 'workflowNode',
    position: node.position,
    data: {
      canvasWidth,
      workflowId: workflowId ?? '',
      nodeId: node.id,
      nodeType: node.type,
      status: node.status,
      executionMode: node.executionMode,
      widthPercent: node.widthPercent,
    },
    draggable: true,
  })), [canvasWidth, workflow?.nodes, workflowId])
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
    if (!workflowId) return
    updateNodePosition(workflowId, node.id, node.position)
  }, [updateNodePosition, workflowId])

  const onConnect = useCallback((connection: Connection) => {
    if (!workflowId || !connection.source || !connection.target) return
    const sourceNode = workflow?.nodes.find((node) => node.id === connection.source)
    const targetNode = workflow?.nodes.find((node) => node.id === connection.target)
    if (!sourceNode || !targetNode) return
    const validation = validateConnection(sourceNode.type, connection.sourceHandle ?? '', targetNode.type, connection.targetHandle ?? '')
    if (!validation.valid) return console.warn('[workflow] Invalid connection:', validation.reason)
    const edgeId = storeAddEdge(workflowId, { sourceNodeId: connection.source, sourcePortId: connection.sourceHandle ?? '', targetNodeId: connection.target, targetPortId: connection.targetHandle ?? '' })
    setEdges((current) => addEdge({ ...connection, id: edgeId, type: 'smoothstep', style: { stroke: '#3B82F6', strokeWidth: 2 } }, current))
  }, [setEdges, storeAddEdge, workflow?.nodes, workflowId])

  const onEdgesDelete = useCallback((deletedEdges: Edge[]) => {
    if (!workflowId) return
    deletedEdges.forEach((edge) => removeEdge(workflowId, edge.id))
  }, [removeEdge, workflowId])

  const onNodesDelete = useCallback((deletedNodes: Node[]) => {
    if (!workflowId) return
    deletedNodes.forEach((node) => {
      removeNode(workflowId, node.id)
    })
  }, [removeNode, workflowId])

  const onDrop = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!workflowId) return
    const plotType = event.dataTransfer.getData('workflow-node-type')
    if (!plotType) return
    const bounds = event.currentTarget.getBoundingClientRect()
    addNode(workflowId, plotType, { x: event.clientX - bounds.left - 100, y: event.clientY - bounds.top - 40 })
  }, [addNode, workflowId])

  const onDragOver = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }, [])

  return (
    <div className="flex h-full w-full flex-col bg-[#0D1117]">
      <WorkflowToolbar workflowId={workflowId} />
      <div className="flex flex-1 overflow-hidden">
        <WorkflowNodePalette workflowId={workflowId} />
        <div ref={flowRef} className="flex-1">
          <ReactFlow nodes={nodes} edges={edges} onDrop={onDrop} onConnect={onConnect} onDragOver={onDragOver} onEdgesDelete={onEdgesDelete} onEdgesChange={onEdgesChange} onNodesChange={onNodesChange} onNodesDelete={onNodesDelete} onNodeDragStop={onNodeDragStop} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
            <Background variant={BackgroundVariant.Dots} color="#1E2530" gap={24} size={1} />
            <Controls style={{ background: '#161B22', border: '1px solid #1E2530' }} />
            <MiniMap style={{ background: '#0D1117', border: '1px solid #1E2530' }} nodeColor="#1E2530" />
          </ReactFlow>
        </div>
      </div>
    </div>
  )
}
