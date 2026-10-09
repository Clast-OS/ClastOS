import { useMemo, useState } from 'react'
import { ExternalLink, Play } from 'lucide-react'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { useWorkspaceStore } from '../../../../stores/workspaceStore'
import { runWorkflow } from '../runWorkflow'
import { qcPlotCurves } from './QcCoveragePlot'
import { resolveTrainScope } from './resolveTrainScope'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const csv = (value: unknown): string[] =>
  typeof value === 'string' ? value.split(',').map((item) => item.trim()).filter(Boolean) : []

/**
 * QC Audit selection: what the audit covers, picked — not typed — from the
 * connected Scope. Empty means "audit everything the Scope passes" and every
 * box renders checked; unticking writes the explicit remainder.
 */
export function QcAuditPropertiesPanel({ workflowId, nodeId, config }: Props) {
  const projectWells = useProjectStore((s) => s.wells)
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const openPlotInWorkspace = useWorkspaceStore((s) => s.openPlotInWorkspace)
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const auditedCurves = useMemo(() => qcPlotCurves(node?.outputs), [node?.outputs])
  const [running, setRunning] = useState(false)
  const scope = useMemo(() => resolveTrainScope(workflow, nodeId, projectWells), [workflow, nodeId, projectWells])
  const patch = (next: Record<string, unknown>) => updateNodeConfig(workflowId, nodeId, { ...config, ...next })

  const target = typeof config.targetMeasurement === 'string' ? config.targetMeasurement.trim() : ''
  const features = csv(config.featureMeasurements)
  // Picker options follow the Scope curve picks (what the backend matches);
  // requirement measurements are the fallback when nothing is picked yet.
  const scopeOptions = useMemo(() => {
    const fromCurves: Array<{ axis: 'measurement' | 'mnemonic'; value: string }> = []
    for (const curve of scope.curves) {
      const value = (curve.measurement ?? curve.name).trim()
      if (!value || fromCurves.some((item) => item.value.toLowerCase() === value.toLowerCase())) continue
      fromCurves.push({ axis: curve.measurement ? 'measurement' : 'mnemonic', value })
    }
    return fromCurves.length > 0 ? fromCurves : scope.measurements
  }, [scope.curves, scope.measurements])
  // The list must always show every available curve — not just what the Scope
  // currently passes — or narrowing once could never be undone. Inventory
  // options come from the scoped wells (all project wells before selection).
  const allOptions = useMemo(() => {
    const scopedIds = new Set(scope.wells.map((item) => item.wellId.toLowerCase()))
    const options = [...scopeOptions]
    for (const well of projectWells) {
      if (scopedIds.size > 0 && !scopedIds.has(well.well_id.toLowerCase())) continue
      for (const dataset of well.datasets) {
        for (const curve of dataset.curves) {
          const value = (curve.measurement ?? curve.name).trim()
          if (!value || options.some((item) => item.value.toLowerCase() === value.toLowerCase())) continue
          options.push({ axis: curve.measurement ? 'measurement' : 'mnemonic', value })
        }
      }
    }
    return options
  }, [projectWells, scope.wells, scopeOptions])
  const allValues = allOptions.map((item) => item.value)
  const effectiveFeatures = features.length > 0 ? features : allValues
  const targetOptions = useMemo(() => {
    const values = allOptions.map((item) => item.value)
    return target && !values.some((item) => item.toLowerCase() === target.toLowerCase()) ? [target, ...values] : values
  }, [allOptions, target])

  const toggleFeature = (value: string) => {
    const lower = value.toLowerCase()
    const checked = effectiveFeatures.some((item) => item.toLowerCase() === lower)
    const next = checked
      ? effectiveFeatures.filter((item) => item.toLowerCase() !== lower)
      : [...effectiveFeatures, value]
    const ordered = allValues.filter((item) => next.some((entry) => entry.toLowerCase() === item.toLowerCase()))
    const extras = next.filter((item) => !ordered.some((entry) => entry.toLowerCase() === item.toLowerCase()))
    const combined = [...ordered, ...extras]
    // A full set with no target is the same as "audit everything": keep
    // config empty. With a target set the list must stay explicit, or the
    // Scope would collapse to the target alone.
    const full = combined.length === allValues.length && allValues.length > 0
    patch({ featureMeasurements: !target && full ? '' : combined.join(', ') })
  }

  const selectAll = () => {
    // Back to audit-everything: empty config with no target, or the explicit
    // full list with a target set (so the Scope keeps passing every curve).
    patch({ featureMeasurements: target ? allValues.join(', ') : '' })
  }

  const isRunning = running || node?.status === 'running'

  return (
    <div className="space-y-3 rounded-[6px] border border-elevated bg-base p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-widest text-slate-500">Audit selection</p>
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
        <p className="text-[11px] text-slate-500">Connect a Scope node to pick the audited target and measurements from its selection.</p>
      )}
      {scope.connected && (
        <>
          <label className="space-y-1 text-[11px] text-slate-300">
            <span>Target curve (optional)</span>
            <select
              className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-slate-200"
              value={target}
              onChange={(e) => {
                const next = e.target.value
                // Features render checked while config stays empty ("audit
                // everything"). Lock that visible set in when a target is
                // picked, or the Scope would collapse to the target alone and
                // the other curves could never come back.
                if (features.length === 0 && allValues.length > 0) {
                  patch({ targetMeasurement: next, featureMeasurements: allValues.join(', ') })
                } else {
                  patch({ targetMeasurement: next })
                }
              }}
              aria-label="Target curve"
            >
              <option value="">No target — audit features only</option>
              {targetOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300">Measurements ({effectiveFeatures.length} selected)</p>
              {allOptions.length > 0 && (
                <button
                  type="button"
                  onClick={selectAll}
                  className="rounded-[6px] border border-elevated px-2 py-0.5 text-[10px] text-slate-400 hover:text-slate-200"
                >
                  Select all
                </button>
              )}
            </div>
            {allOptions.length === 0 && <p className="text-[11px] text-slate-500">No measurements in scope yet. Select curves in the Scope node.</p>}
            <div className="max-h-[160px] space-y-1 overflow-y-auto">
              {allOptions.map((item) => {
                const checked = effectiveFeatures.some((entry) => entry.toLowerCase() === item.value.toLowerCase())
                return (
                  <label key={`${item.axis}:${item.value}`} className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                    <input type="checkbox" checked={checked} onChange={() => toggleFeature(item.value)} className="accent-purple-500" />
                    <span className="font-mono">{item.value}</span>
                    <span className="text-slate-500">{item.axis}</span>
                  </label>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
