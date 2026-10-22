import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent } from 'react'
import {
  addEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type IsValidConnection,
  type Node,
  type ReactFlowInstance,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useShallow } from 'zustand/react/shallow'
import type { TabNode } from 'flexlayout-react'
import { usePlotInstance } from '../../hooks/usePlotInstance'
import type { PlotComponentProps } from '../../features/types'
import { useWorkflowStore } from './store'
import { addQcPipeline, addScopeAttached, isQcPipelineTarget, wantsAttachedScope } from './editor/pipelineTemplates'
import { validateConnection } from './editor/connectionValidator'
import { WorkflowNodeCard } from './editor/components/WorkflowNodeCard'
import { WorkflowToolbar } from './editor/components/WorkflowToolbar'
import type { NodeExecutionMode, NodeStatus } from './editor/types'

type WorkflowFlowNodeData = Record<string, unknown> & {
  workflowId: string
  nodeId: string
  nodeType: string
  status: NodeStatus
  executionMode: NodeExecutionMode
  widthPx: number
}

const WORKFLOW_NODE_TYPES = Object.freeze({
  workflowNode: WorkflowNodeCard,
})

// Hoisted so the ReactFlow element never receives fresh object literals:
// nodeTypes/edgeTypes identity churn triggers @xyflow/react error 002 and
// needless re-renders.
const WORKFLOW_DEFAULT_VIEWPORT = Object.freeze({ x: 0, y: 0, zoom: 1 })
const WORKFLOW_PRO_OPTIONS = Object.freeze({ hideAttribution: true })

type WorkflowViewProps = PlotComponentProps & { isVisible?: boolean; layoutNode?: TabNode }

export default function WorkflowView(props: WorkflowViewProps) {
  const flowRef = useRef<HTMLDivElement>(null)
  const pendingWorkflowIdRef = useRef<string | null>(null)
  const [visible, setVisible] = useState(props.isVisible ?? true)
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance<Node<WorkflowFlowNodeData>, Edge> | null>(null)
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
  const focusRequest = useWorkflowStore((state) => state.focusRequest)
  const clearNodeFocusRequest = useWorkflowStore((state) => state.clearNodeFocusRequest)
  const { instance, updateInstance } = usePlotInstance(props, 'workflow')
  const instanceConfig = (instance?.config as { workflowId?: string } | undefined) ?? {}
  const instanceWorkflowId = typeof instanceConfig.workflowId === 'string' ? instanceConfig.workflowId : null
  const workflowIdsKey = workflows.map((entry) => entry.id).join('|')

  useEffect(() => setVisible(props.isVisible ?? true), [props.isVisible])
  useEffect(() => {
    if (!props.layoutNode) return
    props.layoutNode.setEventListener('visibility', ({ visible: nextVisible }: { visible: boolean }) => {
      window.setTimeout(() => setVisible(nextVisible), 0)
    })
    return () => props.layoutNode?.removeEventListener('visibility')
  }, [props.layoutNode])

  useEffect(() => {
    if (!instance) return
    const selectedWorkflowId = pendingWorkflowIdRef.current ?? instanceWorkflowId
    const selectedWorkflow = selectedWorkflowId
      ? workflows.find((entry) => entry.id === selectedWorkflowId)
      : undefined
    if (selectedWorkflow) {
      pendingWorkflowIdRef.current = null
      if (visible && activeWorkflowId !== selectedWorkflow.id) {
        setActiveWorkflow(selectedWorkflow.id)
      }
      return
    }
    if (pendingWorkflowIdRef.current) return
    const workflowId = createWorkflow()
    pendingWorkflowIdRef.current = workflowId
    updateInstance({
      config: { ...instanceConfig, workflowId },
    })
    if (visible) setActiveWorkflow(workflowId)
  }, [
    activeWorkflowId,
    createWorkflow,
    instance,
    instanceConfig,
    instanceWorkflowId,
    setActiveWorkflow,
    updateInstance,
    visible,
    workflowIdsKey,
  ])

  const workflow = useMemo(() => {
    const workflowId = pendingWorkflowIdRef.current ?? instanceWorkflowId ?? activeWorkflowId
    return workflowId ? workflows.find((entry) => entry.id === workflowId) : undefined
  }, [activeWorkflowId, instanceWorkflowId, workflows])
  const workflowId = workflow?.id ?? null
  useEffect(() => {
    if (!flowInstance || !focusRequest || focusRequest.workflowId !== workflowId) return
    const node = useWorkflowStore.getState().getNode(focusRequest.workflowId, focusRequest.nodeId)
    clearNodeFocusRequest()
    if (!node) return
    void flowInstance.setCenter(node.position.x + node.widthPx / 2, node.position.y + 80, { zoom: flowInstance.getZoom(), duration: 300 })
  }, [clearNodeFocusRequest, flowInstance, focusRequest, workflowId])
  const rfNodes = useMemo<Node<WorkflowFlowNodeData>[]>(() => (workflow?.nodes ?? []).map((node) => ({
    id: node.id,
    type: 'workflowNode',
    position: node.position,
    data: {
      workflowId: workflowId ?? '',
      nodeId: node.id,
      nodeType: node.type,
      status: node.status,
      executionMode: node.executionMode,
      widthPx: node.widthPx,
    },
    draggable: true,
  })), [workflow?.nodes, workflowId])
  const rfEdges = useMemo<Edge[]>(() => (workflow?.edges ?? []).map((edge) => ({
    id: edge.id,
    source: edge.sourceNodeId,
    sourceHandle: edge.sourcePortId,
    target: edge.targetNodeId,
    targetHandle: edge.targetPortId,
    type: 'smoothstep',
    style: { stroke: 'var(--color-accent)', strokeWidth: 2 },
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

  const isValidConnection = useCallback<IsValidConnection<Edge>>((candidate) => {
    if (!candidate.source || !candidate.target) return false
    const sourceNode = workflow?.nodes.find((node) => node.id === candidate.source)
    const targetNode = workflow?.nodes.find((node) => node.id === candidate.target)
    if (!sourceNode || !targetNode) return false
    return validateConnection(
      sourceNode.type,
      candidate.sourceHandle ?? '',
      targetNode.type,
      candidate.targetHandle ?? '',
    ).valid
  }, [workflow?.nodes])

  const onConnect = useCallback((connection: Connection) => {
    if (!workflowId || !connection.source || !connection.target) return
    if (!isValidConnection(connection)) return
    const edgeId = storeAddEdge(workflowId, { sourceNodeId: connection.source, sourcePortId: connection.sourceHandle ?? '', targetNodeId: connection.target, targetPortId: connection.targetHandle ?? '' })
    setEdges((current) => addEdge({ ...connection, id: edgeId, type: 'smoothstep', style: { stroke: 'var(--color-accent)', strokeWidth: 2 } }, current))
  }, [isValidConnection, setEdges, storeAddEdge, workflowId])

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
    const dropPoint = { x: event.clientX - bounds.left - 100, y: event.clientY - bounds.top - 40 }
    // QC-gated nodes cannot run without their upstream: they land with
    // Scope + QC Audit attached (or alone when a Scope already exists).
    // Other scope-hungry compute nodes land with Scope attached the same way.
    if (isQcPipelineTarget(plotType)) {
      addQcPipeline(workflowId, plotType, dropPoint)
      return
    }
    if (wantsAttachedScope(plotType)) {
      addScopeAttached(workflowId, plotType, dropPoint)
      return
    }
    addNode(workflowId, plotType, dropPoint)
  }, [addNode, workflowId])

  const onDragOver = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }, [])

  return (
    <div className="flex h-full w-full flex-col bg-base">
      <WorkflowToolbar workflowId={workflowId} />
      <div className="flex flex-1 overflow-hidden">
        <div ref={flowRef} className="flex-1">
          <ReactFlow nodes={nodes} edges={edges} defaultViewport={WORKFLOW_DEFAULT_VIEWPORT} connectionMode={ConnectionMode.Loose} isValidConnection={isValidConnection} onInit={setFlowInstance} onDrop={onDrop} onConnect={onConnect} onDragOver={onDragOver} onEdgesDelete={onEdgesDelete} onEdgesChange={onEdgesChange} onNodesChange={onNodesChange} onNodesDelete={onNodesDelete} onNodeDragStop={onNodeDragStop} nodeTypes={WORKFLOW_NODE_TYPES} proOptions={WORKFLOW_PRO_OPTIONS}>
            <Background variant={BackgroundVariant.Dots} color="var(--color-elevated)" gap={24} size={1} />
            <Controls style={{ background: 'var(--color-surface)', border: '1px solid var(--color-elevated)' }} />
            <MiniMap style={{ background: 'var(--color-base)', border: '1px solid var(--color-elevated)' }} nodeColor="var(--color-elevated)" />
          </ReactFlow>
        </div>
      </div>
    </div>
  )
}
