import { useMemo, useState } from 'react'
import { ExternalLink, Play } from 'lucide-react'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { useWorkspaceStore } from '../../../../stores/workspaceStore'
import { runWorkflow } from '../runWorkflow'
import { qcPlotCurves } from './QcCoveragePlot'
import { resolveTrainScope } from './resolveTrainScope'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

/**
 * QC Audit coverage: the audit covers everything the connected Scope
 * passes — there is no second curve picker here. Pick curves once in the
 * Scope node; narrow features (if needed) in Benchmark/Train, which inherit
 * the Scope list when left empty.
 */
export function QcAuditPropertiesPanel({ workflowId, nodeId, config }: Props) {
  const projectWells = useProjectStore((s) => s.wells)
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const openPlotInWorkspace = useWorkspaceStore((s) => s.openPlotInWorkspace)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const auditedCurves = useMemo(() => qcPlotCurves(node?.outputs), [node?.outputs])
  const [running, setRunning] = useState(false)
  const scope = useMemo(() => resolveTrainScope(workflow, nodeId, projectWells), [workflow, nodeId, projectWells])

  const isRunning = running || node?.status === 'running'
  // The prediction target lives in the downstream Train/Benchmark node, not
  // here. Surface it so the QC step still answers "what are we predicting?"
  const downstreamTarget = useMemo(() => {
    if (!workflow) return ''
    const downstreamIds = new Set(
      workflow.edges.filter((edge) => edge.sourceNodeId === nodeId).map((edge) => edge.targetNodeId),
    )
    for (const candidate of workflow.nodes) {
      if (!downstreamIds.has(candidate.id)) continue
      if (candidate.type !== 'ml_train_regressor' && candidate.type !== 'ml_model_benchmark') continue
      const value = candidate.config.targetMeasurement
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
    return ''
  }, [workflow, nodeId])

  return (
    <div className="space-y-3 rounded-[6px] border border-elevated bg-base p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-widest text-slate-500">Audit coverage</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={auditedCurves.length === 0}
            title={auditedCurves.length === 0 ? 'Run the audit first' : 'Open the visual audit coverage in a new tab'}
            onClick={() => {
              openPlotInWorkspace('qc_coverage', {
                name: `QC Audit — ${typeof config.nodeLabel === 'string' && config.nodeLabel ? config.nodeLabel : 'coverage'}`,
                config: { workflowId, nodeId, curves: auditedCurves, title: 'QC Audit Coverage' },
              })
            }}
            className="flex items-center gap-1 rounded-[6px] border border-elevated px-2 py-1 text-[11px] text-slate-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ExternalLink size={12} />
            Plot
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => {
              setRunning(true)
              void runWorkflow(workflowId, nodeId).finally(() => setRunning(false))
            }}
            className="flex items-center gap-1 rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play size={12} />
            {isRunning ? 'Auditing…' : 'Run module'}
          </button>
        </div>
      </div>
      {node?.error && <p className="text-[11px] text-red-400">{node.error}</p>}
      {!scope.connected && (
        <p className="text-[11px] text-slate-500">Connect a Scope node — the audit covers every curve the Scope passes.</p>
      )}
      {scope.connected && (
        <>
          <p className="text-[11px] text-slate-300">
            Audits all {scope.curves.length} scope curve{scope.curves.length !== 1 ? 's' : ''} across {scope.wells.length} well{scope.wells.length !== 1 ? 's' : ''} — no second picker. Narrow curves in the Scope node; outlier and split settings below shape the report.
          </p>
          <p className="text-[11px] text-slate-500">
            {downstreamTarget
              ? <>Prediction target (set in Train): <span className="font-mono text-slate-300">{downstreamTarget}</span></>
              : 'No prediction target set yet — pick it in the Train node; the Scope includes it automatically.'}
          </p>
          {scope.curves.length > 0 && (
            <p className="font-mono text-[11px] text-slate-500">
              {scope.curves.map((curve) => curve.measurement ?? curve.name).join(', ')}
            </p>
          )}
          {scope.curves.length === 0 && (
            <p className="text-[11px] text-slate-500">No curves in scope yet. Select curves in the Scope node.</p>
          )}
        </>
      )}
    </div>
  )
}
