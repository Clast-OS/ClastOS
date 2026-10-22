import { memo, useCallback, type MouseEvent as ReactMouseEvent } from 'react'
import type { NodeProps } from '@xyflow/react'
import type { NodeExecutionMode, NodeStatus } from '../types'
import { usePropertiesStore } from '../../../../stores/propertiesStore'
import { useWorkflowStore } from '../../store'
import { getNodeByType } from '../nodes'
import { runWorkflow } from '../runWorkflow'
import { resolveUserNodeLabel } from '../nodes/userNodeLabel'
import { isUserNodeType } from '../nodes/userNode'
import { WorkflowNodePortPairRow } from './WorkflowNodePortPairRow'

interface WorkflowNodeData {
  [key: string]: unknown
  workflowId: string
  nodeId: string
  nodeType: string
  status: NodeStatus
  executionMode: NodeExecutionMode
  widthPx: number
}

const STATUS_COLORS: Record<NodeStatus, string> = { idle: 'var(--color-text-disabled)', running: 'var(--color-accentColor)', done: 'var(--color-success)', error: 'var(--color-error)', stale: 'var(--color-warning)' }
const NODE_WIDTH_STEP = 40

export const WorkflowNodeCard = memo(({ data, isConnectable }: NodeProps) => {
  const workflowData = data as WorkflowNodeData
  const node = useWorkflowStore((state) => state.getNode(workflowData.workflowId, workflowData.nodeId))
  const setNodeExecutionMode = useWorkflowStore((state) => state.setNodeExecutionMode)
  const setNodeWidthPx = useWorkflowStore((state) => state.setNodeWidthPx)
  const setContext = usePropertiesStore((state) => state.setContext)
  const registration = getNodeByType(workflowData.nodeType)
  const selectNode = useCallback(() => setContext({ type: 'workflow_node', workflowId: workflowData.workflowId, nodeId: workflowData.nodeId }), [setContext, workflowData.nodeId, workflowData.workflowId])
  const toggleMode = useCallback((event: ReactMouseEvent<HTMLSpanElement>) => {
    event.stopPropagation()
    if (!node) return
    setNodeExecutionMode(workflowData.workflowId, workflowData.nodeId, node.executionMode === 'eager' ? 'lazy' : 'eager')
  }, [node, setNodeExecutionMode, workflowData.nodeId, workflowData.workflowId])
  const resizeNode = useCallback((delta: number) => (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (!node) return
    setNodeWidthPx(workflowData.workflowId, workflowData.nodeId, node.widthPx + delta)
  }, [node, setNodeWidthPx, workflowData.nodeId, workflowData.workflowId])
  const openNode = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (!node || !registration?.onDoubleClick) return
    event.stopPropagation()
    registration.onDoubleClick({
      workflowId: workflowData.workflowId,
      nodeId: workflowData.nodeId,
      config: node.config,
      getWorkflow: () => useWorkflowStore.getState().getWorkflow(workflowData.workflowId),
    })
  }, [node, registration, workflowData.nodeId, workflowData.workflowId])
  if (!registration || !node) return null
  const Icon = registration.icon
  const rowCount = Math.max(registration.inputs.length, registration.outputs.length)
  const isCompactInputOnly = registration.inputs.length === 1 && registration.outputs.length === 0
  const inputStart = Math.floor((rowCount - registration.inputs.length) / 2)
  const outputStart = Math.floor((rowCount - registration.outputs.length) / 2)
  const label = isUserNodeType(workflowData.nodeType)
    ? resolveUserNodeLabel(workflowData.nodeType, node.config.nodeLabel)
    : typeof node.config.nodeLabel === 'string' && node.config.nodeLabel.trim()
      ? node.config.nodeLabel
      : registration.displayName

  return (
    <div onClick={selectNode} onDoubleClick={openNode} title={registration.onDoubleClick ? 'Double-click to open the node view' : undefined} className="overflow-hidden rounded-[6px] border border-elevated shadow-xl" style={{ background: 'var(--color-surface)', width: isCompactInputOnly ? Math.min(node.widthPx, 280) : node.widthPx }}>
      <div className="flex items-center gap-2 px-3 py-2" style={{ background: registration.color }}>
        <Icon size={14} className="shrink-0 text-white" />
        <span className="flex-1 truncate text-sm font-medium text-white">{label}</span>
        <div className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_COLORS[node.status] }} title={node.status} />
        {!isCompactInputOnly && (
          <>
            <button type="button" onClick={resizeNode(-NODE_WIDTH_STEP)} className="rounded bg-black/15 px-1 text-xs text-white transition-colors hover:bg-black/25" title="Smaller node">-</button>
            <button type="button" onClick={resizeNode(NODE_WIDTH_STEP)} className="rounded bg-black/15 px-1 text-xs text-white transition-colors hover:bg-black/25" title="Larger node">+</button>
          </>
        )}
        <span onClick={toggleMode} className="cursor-pointer select-none rounded px-1 text-xs text-white" style={{ background: node.executionMode === 'eager' ? 'var(--color-success)' : 'var(--color-warning)' }} title="Click to toggle eager/lazy">{node.executionMode === 'eager' ? 'A' : 'M'}</span>
      </div>
      <div className="space-y-1 px-3 py-2">
        {Array.from({ length: rowCount }, (_, index) => (
          <WorkflowNodePortPairRow
            key={`${registration.type}-${index}`}
            input={registration.inputs[index - inputStart]}
            output={registration.outputs[index - outputStart]}
            isConnectable={isConnectable}
          />
        ))}
      </div>
      {node.status === 'stale' && <div className="border-t border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-400">Upstream changed - re-run needed</div>}
      {node.status === 'error' && node.error && <div className="truncate border-t border-red-500/20 bg-red-500/10 px-3 py-1 text-xs text-red-400">{node.error}</div>}
      {node.executionMode === 'lazy' && node.status !== 'running' && <div className="border-t border-elevated px-3 py-2"><button type="button" onClick={(event) => { event.stopPropagation(); void runWorkflow(workflowData.workflowId, workflowData.nodeId) }} title="Run this node and its upstream scope" className="w-full rounded-[6px] bg-elevated px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-borderColor">Run</button></div>}
    </div>
  )
})

WorkflowNodeCard.displayName = 'WorkflowNodeCard'
