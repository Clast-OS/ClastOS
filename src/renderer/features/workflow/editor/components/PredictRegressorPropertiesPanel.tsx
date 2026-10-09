import { useEffect, useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { fetchSavedModels, type SavedModelSummary } from '../modelLibrary'
import { resolvePredictModel } from './resolvePredictModel'
import { resolveTrainScope } from './resolveTrainScope'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const str = (value: unknown): string => (typeof value === 'string' && value ? value : '—')
const num = (value: unknown): string => (typeof value === 'number' && Number.isFinite(value) ? String(value) : '—')
const arr = (value: unknown): string[] => (Array.isArray(value) ? value.map((item) => String(item)) : [])

const selectedWellIds = (value: unknown): string[] => {
  if (typeof value === 'string' && value.trim()) return value.split(',').map((item) => item.trim()).filter(Boolean)
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  return []
}

export function PredictRegressorPropertiesPanel({ workflowId, nodeId, config }: Props) {
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const projectWells = useProjectStore((s) => s.wells)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const [running, setRunning] = useState(false)
  const [savedModels, setSavedModels] = useState<SavedModelSummary[] | null>(null)
  const incoming = useMemo(() => resolvePredictModel(workflow, nodeId), [workflow, nodeId])
  const isRunning = running || node?.status === 'running'
  const metrics = (incoming.model?.metrics ?? incoming.summary ?? {}) as Record<string, unknown>
  const resultSummary = (node?.outputs as Record<string, unknown> | undefined)?.summary as Record<string, unknown> | undefined
  const patch = (next: Record<string, unknown>) => updateNodeConfig(workflowId, nodeId, { ...config, ...next })

  const modelSource = config.modelSource === 'saved' ? 'saved' : 'wire'
  const savedModelId = typeof config.savedModelId === 'string' ? config.savedModelId : ''
  const selectedWells = selectedWellIds(config.predictWellIds)

  // Well roster comes from the connected Scope node: live contract after a run,
  // configured selection before it.
  const scopeWells = useMemo(() => resolveTrainScope(workflow, nodeId, projectWells).wells, [workflow, nodeId, projectWells])

  useEffect(() => {
    if (modelSource !== 'saved') return
    let cancelled = false
    fetchSavedModels()
      .then((models) => { if (!cancelled) setSavedModels(models) })
      .catch(() => { if (!cancelled) setSavedModels([]) })
    return () => { cancelled = true }
  }, [modelSource])

  const toggleWell = (wellId: string) => {
    const next = selectedWells.includes(wellId)
      ? selectedWells.filter((item) => item !== wellId)
      : [...selectedWells, wellId]
    patch({ predictWellIds: next.join(', ') })
  }

  const activeModel = modelSource === 'wire' ? incoming.model : null
  const savedSelection = savedModels?.find((item) => item.model_id === savedModelId) ?? null

  // Scope provenance for the run: a direct scope wire wins; otherwise a Train
  // model wire reuses the Train node's scope (raw or QC clean_scope). With
  // neither, the well roster below is project fallback and the run must fail.
  const scopeEdge = workflow?.edges.find((edge) => edge.targetNodeId === nodeId && edge.targetPortId === 'scope') ?? null
  const scopeSource = scopeEdge ? workflow?.nodes.find((node) => node.id === scopeEdge.sourceNodeId) : undefined
  const scopeContract = (scopeSource?.outputs?.scope ?? scopeSource?.outputs?.clean_scope) as
    | { resolved?: unknown[] }
    | undefined
  const scopeRanEmpty = Boolean(scopeEdge) && Array.isArray(scopeContract?.resolved) && scopeContract.resolved.length === 0

  return (
    <div className="space-y-3 rounded-[6px] border border-elevated bg-base p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-widest text-slate-500">Prediction</p>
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
          {isRunning ? 'Predicting…' : 'Run module'}
        </button>
      </div>
      {isRunning && <p className="animate-pulse text-[11px] text-slate-400">Applying the model to scoped wells — the panel updates when the run finishes.</p>}
      {node?.error && <p className="text-[11px] text-red-400">{node.error}</p>}
      {!scopeEdge && incoming.connected && (
        <p className="text-[11px] text-slate-500">No Scope wire — Predict reuses the Train node&apos;s scope, including its QC split plan.</p>
      )}
      {scopeRanEmpty && (
        <p className="text-[11px] text-amber-300">The connected Scope resolved no curves — check its requirements and dataset filter, then re-run.</p>
      )}

      <label className="space-y-1 text-[11px] text-slate-300">
        <span>Model source</span>
        <select
          className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-slate-200"
          value={modelSource}
          onChange={(e) => patch({ modelSource: e.target.value === 'saved' ? 'saved' : 'wire' })}
        >
          <option value="wire">From connected Train node</option>
          <option value="saved">Saved model</option>
        </select>
      </label>

      {modelSource === 'wire' && (
        <>
          {!incoming.connected && (
            <p className="text-[11px] text-slate-500">Connect a Train node’s model output to this Predict node’s model input, or switch to a saved model.</p>
          )}
          {incoming.connected && !incoming.model && (
            <p className="text-[11px] text-amber-300">Model edge connected, but Train hasn’t produced a model yet — run the Train module first.</p>
          )}
          {incoming.model && (
            <div className="space-y-1 text-[11px] text-slate-300">
              <p className="font-mono text-slate-200">
                {str(incoming.model.algorithm)} → {str(incoming.model.target)}{incoming.model.target_unit ? ` [${String(incoming.model.target_unit)}]` : ''}
              </p>
              <p className="font-mono text-slate-500">features: {arr(incoming.model.feature_names).join(', ') || '—'}</p>
              <p className="text-slate-500">
                train RMSE {num(metrics.rmse)} · R² {num(metrics.r2)} · bias {num(metrics.bias)}
              </p>
            </div>
          )}
        </>
      )}

      {modelSource === 'saved' && (
        <>
          {savedModels === null && <p className="text-[11px] text-slate-500">Loading saved models…</p>}
          {savedModels !== null && savedModels.length === 0 && (
            <p className="text-[11px] text-amber-300">No saved models yet — train a model and use “Save model” in the Train node.</p>
          )}
          {savedModels !== null && savedModels.length > 0 && (
            <label className="space-y-1 text-[11px] text-slate-300">
              <span>Saved model</span>
              <select
                className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-slate-200"
                value={savedModelId}
                onChange={(e) => patch({ savedModelId: e.target.value })}
              >
                <option value="">Select saved model…</option>
                {savedModels.map((item) => (
                  <option key={item.model_id} value={item.model_id}>
                    {item.name} · {item.algorithm} → {item.target}
                  </option>
                ))}
              </select>
            </label>
          )}
          {savedSelection && (
            <p className="text-[11px] text-slate-500">
              {savedSelection.algorithm} → {savedSelection.target}
              {savedSelection.summary_json && Number(savedSelection.summary_json.rmse) > 0 && ` · RMSE ${num(savedSelection.summary_json.rmse)} · R² ${num(savedSelection.summary_json.r2)}`}
            </p>
          )}
        </>
      )}

      {activeModel && !activeModel.target && <p className="text-[11px] text-amber-300">Model bundle has no target.</p>}

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-300">Prediction wells ({selectedWells.length}/{scopeWells.length})</p>
          {scopeWells.length > 0 && (
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => patch({ predictWellIds: scopeWells.map((item) => item.wellId).join(', ') })}
                className="rounded-[6px] border border-elevated px-2 py-0.5 text-[10px] text-slate-400 hover:text-slate-200"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => patch({ predictWellIds: '' })}
                className="rounded-[6px] border border-elevated px-2 py-0.5 text-[10px] text-slate-400 hover:text-slate-200"
              >
                None
              </button>
            </div>
          )}
        </div>
        {scopeWells.length === 0 && (
          <p className="text-[11px] text-slate-500">Connect a Scope node — leave empty to predict on every scoped well.</p>
        )}
        {scopeWells.length > 0 && selectedWells.length === 0 && (
          <p className="text-[11px] text-slate-500">No wells picked — the prediction runs on all scoped wells.</p>
        )}
        <div className="max-h-[160px] space-y-1 overflow-y-auto">
          {scopeWells.map((item) => {
            const checked = selectedWells.includes(item.wellId)
            return (
              <label key={item.wellId} className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                <input type="checkbox" checked={checked} onChange={() => toggleWell(item.wellId)} className="accent-purple-500" />
                <span className="truncate">{item.wellName}</span>
              </label>
            )
          })}
        </div>
      </div>

      {node?.status === 'done' && resultSummary != null && (
        resultSummary.saved_to_database === false ? (
          <p className="text-[11px] text-amber-300">
            Predicted {str(resultSummary.predicted_curve)} over {num(resultSummary.sample_count)} samples — not saved. “Save result to project” is off in the Save tab.
          </p>
        ) : (
          <p className="text-[11px] text-slate-500">
            Wrote {str(resultSummary.predicted_curve)} over {num(resultSummary.sample_count)} samples
            {arr(resultSummary.predicted_wells).length > 0 ? ` in ${arr(resultSummary.predicted_wells).join(', ')}` : ''}.
          </p>
        )
      )}
    </div>
  )
}
