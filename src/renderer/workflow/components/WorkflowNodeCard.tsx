import { memo, useCallback, type MouseEvent as ReactMouseEvent } from 'react'
import type { NodeProps } from '@xyflow/react'
import { getPlotRegistration } from '../../plots'
import type { NodeExecutionMode, NodeStatus } from '../types'
import { WorkflowNodePortRow } from './WorkflowNodePortRow'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'

interface WorkflowNodeData {
  [key: string]: unknown
  canvasWidth: number
  workflowId: string
  nodeId: string
  nodeType: string
  status: NodeStatus
  executionMode: NodeExecutionMode
  widthPercent: number
}

const STATUS_COLORS: Record<NodeStatus, string> = { idle: '#475569', running: '#3B82F6', done: '#10B981', error: '#EF4444', stale: '#F59E0B' }
const MIN_NODE_WIDTH = 260
const MAX_NODE_WIDTH = 520
const NODE_WIDTH_STEP = 2

export const WorkflowNodeCard = memo(({ data }: NodeProps) => {
  const workflowData = data as WorkflowNodeData
  const node = useWorkflowStore((state) => state.getNode(workflowData.workflowId, workflowData.nodeId))
  const setNodeExecutionMode = useWorkflowStore((state) => state.setNodeExecutionMode)
  const setNodeWidthPercent = useWorkflowStore((state) => state.setNodeWidthPercent)
  const setContext = usePropertiesStore((state) => state.setContext)
  const registration = getPlotRegistration(workflowData.nodeType)
  const selectNode = useCallback(() => setContext({ type: 'workflow_node', workflowId: workflowData.workflowId, nodeId: workflowData.nodeId }), [setContext, workflowData.nodeId, workflowData.workflowId])
  const toggleMode = useCallback((event: ReactMouseEvent<HTMLSpanElement>) => {
    event.stopPropagation()
    if (!node) return
    setNodeExecutionMode(workflowData.workflowId, workflowData.nodeId, node.executionMode === 'eager' ? 'lazy' : 'eager')
  }, [node, setNodeExecutionMode, workflowData.nodeId, workflowData.workflowId])
  const resizeNode = useCallback((delta: number) => (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (!node) return
    setNodeWidthPercent(workflowData.workflowId, workflowData.nodeId, node.widthPercent + delta)
  }, [node, setNodeWidthPercent, workflowData.nodeId, workflowData.workflowId])
  if (!registration || !node) return null
  const Icon = registration.icon
  const width = Math.round(Math.max(MIN_NODE_WIDTH, Math.min(MAX_NODE_WIDTH, workflowData.canvasWidth * (node.widthPercent / 100))))

  return (
    <div onClick={selectNode} className="overflow-hidden rounded-[6px] border border-[#1E2530] shadow-xl" style={{ background: '#161B22', width }}>
      <div className="flex items-center gap-2 px-3 py-2" style={{ background: registration.node.color }}>
        <Icon size={14} className="shrink-0 text-white" />
        <span className="flex-1 truncate text-sm font-medium text-white">{registration.displayName}</span>
        <div className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_COLORS[node.status] }} title={node.status} />
        <button type="button" onClick={resizeNode(-NODE_WIDTH_STEP)} className="rounded bg-black/15 px-1 text-xs text-white transition-colors hover:bg-black/25" title="Smaller node">-</button>
        <button type="button" onClick={resizeNode(NODE_WIDTH_STEP)} className="rounded bg-black/15 px-1 text-xs text-white transition-colors hover:bg-black/25" title="Larger node">+</button>
        <span onClick={toggleMode} className="cursor-pointer select-none rounded px-1 text-xs text-white" style={{ background: node.executionMode === 'eager' ? '#10B981' : '#F59E0B' }} title="Click to toggle eager/lazy">{node.executionMode === 'eager' ? 'A' : 'M'}</span>
      </div>
      <div className="space-y-2 px-3 py-2">
        {registration.node.inputs.length > 0 && (
          <div className="space-y-1">
            {registration.node.inputs.map((port) => <WorkflowNodePortRow key={port.id} port={port} type="target" />)}
          </div>
        )}
        {registration.node.outputs.length > 0 && (
          <div className="space-y-1 border-t border-[#1E2530] pt-2">
            {registration.node.outputs.map((port) => <WorkflowNodePortRow key={port.id} port={port} type="source" />)}
          </div>
        )}
      </div>
      {node.status === 'stale' && <div className="border-t border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs text-amber-400">Upstream changed - re-run needed</div>}
      {node.status === 'error' && node.error && <div className="truncate border-t border-red-500/20 bg-red-500/10 px-3 py-1 text-xs text-red-400">{node.error}</div>}
      {node.executionMode === 'lazy' && node.status !== 'running' && <div className="border-t border-[#1E2530] px-3 py-2"><button type="button" onClick={(event) => { event.stopPropagation(); console.log('[workflow] manual run:', workflowData.nodeId) }} className="w-full rounded-[6px] bg-[#1E2530] px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-[#2D3748]">Run</button></div>}
    </div>
  )
})

WorkflowNodeCard.displayName = 'WorkflowNodeCard'
