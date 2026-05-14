import { Clock, Play, Save, Zap } from 'lucide-react'
import { useState } from 'react'
import { runWorkflow } from '../runWorkflow'
import { saveWorkflowDocument } from '../workflowLibrary'
import { useProjectStore } from '../../shared/stores/projectStore'
import { useWorkflowStore } from '../../stores/workflowStore'

interface Props {
  workflowId: string | null
}

export function WorkflowToolbar({ workflowId }: Props) {
  const [running, setRunning] = useState(false)
  const [saving, setSaving] = useState(false)
  const getWorkflow = useWorkflowStore((state) => state.getWorkflow)
  const setAllNodesExecutionMode = useWorkflowStore((state) => state.setAllNodesExecutionMode)
  const refreshProjectBrowser = useProjectStore((state) => state.refreshProjectBrowser)
  const workflow = workflowId ? getWorkflow(workflowId) : null

  if (!workflow) {
    return <div className="h-10 shrink-0 border-b border-elevated bg-base" />
  }

  const allEager = workflow.nodes.every((node) => node.executionMode === 'eager')

  return (
    <div className="flex h-10 shrink-0 items-center gap-3 border-b border-elevated bg-base px-3">
      <span className="text-sm font-medium text-slate-300">{workflow.name}</span>
      <div className="flex-1" />
      <button
        type="button"
        onClick={() => setAllNodesExecutionMode(workflow.id, allEager ? 'lazy' : 'eager')}
        className="flex items-center gap-1 rounded-[6px] px-2 py-1 text-xs text-white"
        style={{ background: allEager ? 'var(--color-success)' : 'var(--color-warning)' }}
        title={allEager ? 'All nodes: Eager (auto-run)' : 'All nodes: Lazy (manual run)'}
      >
        {allEager ? <Zap size={12} /> : <Clock size={12} />}
        {allEager ? 'Eager' : 'Lazy'}
      </button>
      <button
        type="button"
        disabled={saving}
        onClick={() => {
          setSaving(true)
          void saveWorkflowDocument(workflow)
            .then(() => refreshProjectBrowser({ invalidateCanvas: false }))
            .catch((error: unknown) => {
              window.alert(error instanceof Error ? error.message : 'Failed to save workflow.')
            })
            .finally(() => setSaving(false))
        }}
        className="flex items-center gap-1 rounded-[6px] border border-elevated px-3 py-1 text-xs text-white transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Save size={12} />
        {saving ? 'Saving' : 'Save'}
      </button>
      <button
        type="button"
        disabled={running}
        onClick={() => {
          setRunning(true)
          void runWorkflow(workflow.id).finally(() => setRunning(false))
        }}
        className="flex items-center gap-1 rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Play size={12} />
        {running ? 'Running' : 'Run All'}
      </button>
    </div>
  )
}
