import { getPlotRegistration } from '../../plots'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import type { PlotPropertiesProps } from '../types'

export default function WorkflowProperties(_props: PlotPropertiesProps) {
  const context = usePropertiesStore((state) => state.context)
  const getNode = useWorkflowStore((state) => state.getNode)

  if (!context || context.type !== 'workflow_node') {
    return <div className="p-4 text-xs text-slate-500">Click a node to see its properties.</div>
  }

  const node = getNode(context.workflowId, context.nodeId)
  const registration = node ? getPlotRegistration(node.type) : null
  if (!node || !registration) return null

  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="mb-1 text-xs uppercase tracking-widest text-slate-500">{registration.displayName}</p>
        <p className="text-xs text-slate-600">{registration.description}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Status</p>
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full" style={{ background: node.status === 'done' ? '#10B981' : node.status === 'error' ? '#EF4444' : '#475569' }} />
          <span className="text-xs capitalize text-slate-300">{node.status}</span>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Execution Mode</p>
        <p className="text-xs capitalize text-slate-300">{node.executionMode}</p>
      </div>
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-slate-500">Node Type</p>
        <p className="text-xs text-slate-300">{node.type}</p>
      </div>
    </div>
  )
}
