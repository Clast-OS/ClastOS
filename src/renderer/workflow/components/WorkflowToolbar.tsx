import { Clock, Play, Zap } from 'lucide-react'
import { useWorkflowStore } from '../../stores/workflowStore'

interface Props {
  workflowId: string | null
}

export function WorkflowToolbar({ workflowId }: Props) {
  const getWorkflow = useWorkflowStore((state) => state.getWorkflow)
  const setAllNodesExecutionMode = useWorkflowStore((state) => state.setAllNodesExecutionMode)
  const workflow = workflowId ? getWorkflow(workflowId) : null

  if (!workflow) {
    return <div className="h-10 shrink-0 border-b border-[#1E2530] bg-[#0D1117]" />
  }

  const allEager = workflow.nodes.every((node) => node.executionMode === 'eager')

  return (
    <div className="flex h-10 shrink-0 items-center gap-3 border-b border-[#1E2530] bg-[#0D1117] px-3">
      <span className="text-sm font-medium text-slate-300">{workflow.name}</span>
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => setAllNodesExecutionMode(workflow.id, allEager ? 'lazy' : 'eager')}
        className="flex items-center gap-1 rounded-[6px] px-2 py-1 text-xs text-white"
        style={{ background: allEager ? '#10B981' : '#F59E0B' }}
        title={allEager ? 'All nodes: Eager (auto-run)' : 'All nodes: Lazy (manual run)'}
      >
        {allEager ? <Zap size={12} /> : <Clock size={12} />}
        {allEager ? 'Eager' : 'Lazy'}
      </button>
      <button type="button" onClick={() => console.log('[workflow] Run All - PROMPT 3')} className="flex items-center gap-1 rounded-[6px] bg-[#3B82F6] px-3 py-1 text-xs text-white transition-colors hover:bg-[#2563EB]">
        <Play size={12} />
        Run All
      </button>
    </div>
  )
}
