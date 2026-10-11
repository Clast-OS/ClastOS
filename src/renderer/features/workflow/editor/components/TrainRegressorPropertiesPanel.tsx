import { useEffect, useMemo, useState } from 'react'
import { Lock, Play, Save, Unlock } from 'lucide-react'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { saveSavedModel } from '../modelLibrary'
import { resolveTrainScope } from './resolveTrainScope'
import { resolveQcSplitPlan } from './resolveQcSplitPlan'
import {
  buildInventoryMeasurementMap,
  measurementForName,
  repairFeaturesToMeasurements,
} from './trainFeatureRepair'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

const csv = (value: unknown): string[] =>
  typeof value === 'string' ? value.split(',').map((item) => item.trim()).filter(Boolean) : []

const num = (value: unknown): string => (typeof value === 'number' && Number.isFinite(value) ? String(value) : '—')
const str = (value: unknown): string => (typeof value === 'string' && value ? value : '—')
const arr = (value: unknown): string[] => (Array.isArray(value) ? value.map((item) => String(item)) : [])

export function TrainRegressorPropertiesPanel({ workflowId, nodeId, config }: Props) {
  const projectWells = useProjectStore((s) => s.wells)
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const [running, setRunning] = useState(false)
  const [savingModel, setSavingModel] = useState(false)
  const scope = useMemo(() => resolveTrainScope(workflow, nodeId, projectWells), [workflow, nodeId, projectWells])
  const patch = (next: Record<string, unknown>) => updateNodeConfig(workflowId, nodeId, { ...config, ...next })

  const target = typeof config.targetMeasurement === 'string' ? config.targetMeasurement.trim() : ''
  const features = csv(config.featureMeasurements)
  // Blind wells default to the QC split plan inherited through the clean_scope
  // wire and display read-only; the override switch unlocks manual control.
  // With no plan upstream yet there is nothing to inherit, so the list is
  // manual from the start instead of a disabled dead-end.
  const splitPlan = useMemo(() => resolveQcSplitPlan(workflow, nodeId), [workflow, nodeId])
  const overrideBlind = config.blindWellSource === 'manual'
  const manualMode = overrideBlind || !splitPlan
  const inheritedBlind = splitPlan?.blindWells ?? []
  const manualBlind = csv(config.blindWellIds)
  const effectiveBlind = manualMode ? manualBlind : inheritedBlind
  const blind = new Set(effectiveBlind.map((item) => item.toLowerCase()))
  // Inventory-backed mnemonic → measurement map for the scoped wells, so
  // per-well mnemonics (GR here, GR_1 there) resolve to one shared name.
  const inventoryMap = useMemo(
    () => buildInventoryMeasurementMap(projectWells, scope.wells.map((item) => item.wellId)),
    [projectWells, scope.wells],
  )
  // Picker options name each log once as its measurement: requirements and
  // curve picks carrying mnemonics are resolved through the inventory, so
  // the list never asks for GR and GR_1 as two separate features.
  const scopeOptions = useMemo(() => {
    const options: Array<{ axis: 'measurement' | 'mnemonic'; value: string }> = []
    const push = (axis: 'measurement' | 'mnemonic', value: string) => {
      const trimmed = value.trim()
      if (!trimmed || options.some((item) => item.value.toLowerCase() === trimmed.toLowerCase())) return
      options.push({ axis, value: trimmed })
    }
    for (const req of scope.measurements) {
      if (req.axis === 'measurement') push('measurement', req.value)
      else {
        const resolved = measurementForName(inventoryMap, req.value)
        if (resolved) push('measurement', resolved)
        else push('mnemonic', req.value)
      }
    }
    for (const curve of scope.curves) {
      const resolved = (curve.measurement ?? '').trim() || measurementForName(inventoryMap, curve.name)
      if (resolved) push('measurement', resolved)
      else if (options.length === 0) push('mnemonic', curve.name)
    }
    if (options.length === 0) {
      const scopedIds = new Set(scope.wells.map((item) => item.wellId.toLowerCase()))
      for (const well of projectWells) {
        if (scopedIds.size > 0 && !scopedIds.has(well.well_id.toLowerCase())) continue
        for (const dataset of well.datasets) {
          for (const curve of dataset.curves) {
            const value = (curve.measurement ?? curve.name).trim()
            if (!value) continue
            push(curve.measurement ? 'measurement' : 'mnemonic', value)
          }
        }
      }
    }
    return options
  }, [scope.curves, scope.measurements, scope.wells, projectWells, inventoryMap])
  // Stale mnemonic picks (saved before measurement-first options): one click
  // rewrites them to measurement names, which also re-scopes the Scope node
  // through the downstream-requirements effect.
  const featureRepair = useMemo(
    () => repairFeaturesToMeasurements(features, inventoryMap),
    [features, inventoryMap],
  )
  const targetMeasurementOfTarget = useMemo(() => (
    scope.curves.find((curve) => curve.name.toLowerCase() === target.toLowerCase())?.measurement ?? null
  ), [scope.curves, target])
  const targetOptions = useMemo(() => {
    const values = scopeOptions.map((item) => item.value)
    return target && !values.some((item) => item.toLowerCase() === target.toLowerCase()) ? [target, ...values] : values
  }, [scopeOptions, target])

  const toggleFeature = (value: string) => {
    const lower = value.toLowerCase()
    const next = features.some((item) => item.toLowerCase() === lower)
      ? features.filter((item) => item.toLowerCase() !== lower)
      : [...features, value]
    const ordered = scopeOptions.map((item) => item.value).filter((item) => next.some((entry) => entry.toLowerCase() === item.toLowerCase()))
    const extras = next.filter((item) => !ordered.some((entry) => entry.toLowerCase() === item.toLowerCase()))
    patch({ featureMeasurements: [...ordered, ...extras].join(', ') })
  }

  const syncFromScope = () => {
    const banned = new Set([target.toLowerCase(), (targetMeasurementOfTarget ?? '').toLowerCase()].filter(Boolean))
    patch({ featureMeasurements: scopeOptions.map((item) => item.value).filter((value) => !banned.has(value.toLowerCase())).join(', ') })
  }
  const unavailableFeatures = features.filter(
    (item) => scopeOptions.length > 0 && !scopeOptions.some((option) => option.value.toLowerCase() === item.toLowerCase()),
  )
  // Scope is the source of truth: once it has run, configured features that
  // resolve nowhere are dropped silently instead of nagging every render.
  // (Pre-run picks carry no measurements yet, so nothing is dropped then.)
  useEffect(() => {
    if (!scope.fromRun || scopeOptions.length === 0 || unavailableFeatures.length === 0) return
    const keep = features.filter(
      (item) => !unavailableFeatures.some((dead) => dead.toLowerCase() === item.toLowerCase()),
    )
    updateNodeConfig(workflowId, nodeId, { ...config, featureMeasurements: keep.join(', ') })
  }, [scope.fromRun, scopeOptions, config.featureMeasurements])
  const isRunning = running || node?.status === 'running'
  const summary = (node?.outputs as Record<string, unknown> | undefined)?.summary as Record<string, unknown> | undefined
  const trainedModel = (node?.outputs as Record<string, unknown> | undefined)?.model as Record<string, unknown> | undefined
  const savedModelLabel = typeof config.savedModelName === 'string' && config.savedModelName.trim() ? config.savedModelName : 'model'

  const setBlind = (wellName: string, isBlind: boolean) => {
    const names = scope.wells.map((item) => item.wellName)
    const next = names.filter((name) => (name === wellName ? isBlind : blind.has(name.toLowerCase())))
    // Manual picks are explicit: mark the source manual so a later QC run
    // cannot silently switch back to the inherited plan.
    patch({ blindWellIds: next.join(', '), blindWellSource: 'manual' })
  }

  const toggleOverride = () => {
    // With no QC plan there is nothing to follow or return to: stay manual
    // and never wipe the picks.
    if (!splitPlan) {
      if (!overrideBlind) patch({ blindWellSource: 'manual', blindWellIds: manualBlind.join(', ') })
      return
    }
    // Switching to manual seeds the override with the inherited split so the
    // user edits from the QC recommendation rather than a blank slate.
    patch({ blindWellSource: overrideBlind ? 'qc_split_plan' : 'manual', blindWellIds: overrideBlind ? '' : effectiveBlind.join(', ') })
  }

  return (
    <div className="space-y-3 rounded-[6px] border border-elevated bg-base p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-widest text-slate-500">Training selection</p>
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
          {isRunning ? 'Training…' : 'Run module'}
        </button>
      </div>
      {isRunning && <p className="animate-pulse text-[11px] text-slate-400">Training on scoped wells — the panel updates when the run finishes.</p>}
      {node?.error && <p className="text-[11px] text-red-400">{node.error}</p>}
      {node?.status === 'done' && trainedModel && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={typeof config.savedModelName === 'string' ? config.savedModelName : `${str(summary?.target)} model`}
            onChange={(e) => patch({ savedModelName: e.target.value })}
            placeholder="Saved model name"
            aria-label="Saved model name"
            className="min-w-0 flex-1 rounded-[6px] border border-elevated bg-base px-2 py-1 text-[11px] text-slate-200"
          />
          <button
            type="button"
            disabled={savingModel}
            onClick={() => {
              setSavingModel(true)
              const modelId = typeof config.savedModelId === 'string' && config.savedModelId ? config.savedModelId : crypto.randomUUID()
              const name = (typeof config.savedModelName === 'string' && config.savedModelName.trim()) || `${str(summary?.target)} model`
              void saveSavedModel({ model_id: modelId, name, model_json: trainedModel, summary_json: summary ?? null })
                .then(() => patch({ savedModelId: modelId, savedModelName: name }))
                .catch((error: unknown) => {
                  window.alert(error instanceof Error ? error.message : 'Failed to save the model.')
                })
                .finally(() => setSavingModel(false))
            }}
            className="flex items-center gap-1 rounded-[6px] border border-elevated px-2 py-1 text-[11px] text-slate-300 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={12} />
            {savingModel ? 'Saving…' : config.savedModelId ? 'Update saved model' : 'Save model'}
          </button>
        </div>
      )}
      {Boolean(config.savedModelId) && (
        <p className="text-[10px] text-slate-500">
          Saved as “{savedModelLabel}” — Predict nodes can load it without a wire.
        </p>
      )}
      {node?.status === 'done' && summary && (
        <div className="space-y-1 rounded-[6px] border border-elevated bg-base p-2 text-[11px] text-slate-300">
          <p className="font-mono text-slate-200">
            {str(summary.algorithm)} → {str(summary.target)} · RMSE {num(summary.rmse)} · R² {num(summary.r2)} · bias {num(summary.bias)}
          </p>
          <p className="text-slate-500">
            Trained on {num(summary.train_sample_count)} rows
            {Number(summary.blind_sample_count) > 0
              ? ` · blind ${num(summary.blind_sample_count)} rows (${arr(summary.blind_wells).join(', ') || 'unnamed wells'})`
              : ' · no blind wells (resubstitution scores)'}
          </p>
          {arr(summary.dropped_features).length > 0 && (
            <p className="text-amber-300">Skipped (not in scope): {arr(summary.dropped_features).join(', ')}</p>
          )}
        </div>
      )}
      {!scope.connected && (
        <p className="text-[11px] text-slate-500">Connect a Scope node to pick the target, features, and training wells from its selection.</p>
      )}
      {scope.connected && (
        <>
          <label className="space-y-1 text-[11px] text-slate-300">
            <span>Target curve</span>
            <select
              className="w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-slate-200"
              value={target}
              onChange={(e) => patch({ targetMeasurement: e.target.value })}
            >
              <option value="">Select target…</option>
              {targetOptions.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300">
                Features ({features.length === 0 ? `inheriting ${scopeOptions.length}` : `${features.length} selected`})
              </p>
              {scopeOptions.length > 0 && (
                <button
                  type="button"
                  onClick={syncFromScope}
                  title={`Adopt scope curves: ${scopeOptions.map((item) => item.value).join(', ')}`}
                  className="rounded-[6px] border border-elevated px-2 py-0.5 text-[10px] text-slate-400 hover:text-slate-200"
                >
                  Use scope curves ({scopeOptions.length})
                </button>
              )}
            </div>
            {scopeOptions.length === 0 && <p className="text-[11px] text-slate-500">No measurements in scope yet. Add requirements in the Scope node.</p>}
            {scopeOptions.length > 0 && features.length === 0 && (
              <p className="text-[11px] text-slate-500">Empty inherits every scope curve minus the target — tick to narrow to a subset.</p>
            )}
            {featureRepair.changed && features.length > 0 && (
              <div className="space-y-1 rounded-[6px] border border-amber-500/40 bg-amber-500/10 p-2">
                <p className="text-[11px] text-amber-300">
                  These picks split one log into per-well mnemonics — no dataset holds both, so training fails. Rewrite as measurement names:
                </p>
                <p className="font-mono text-[11px] text-amber-200">{featureRepair.repaired.join(', ') || '—'}</p>
                <button
                  type="button"
                  onClick={() => patch({ featureMeasurements: featureRepair.repaired.join(', ') })}
                  className="rounded-[6px] border border-amber-500/40 px-2 py-0.5 text-[10px] text-amber-200 hover:text-amber-100"
                >
                  Use measurement names
                </button>
              </div>
            )}
            <div className="max-h-[160px] space-y-1 overflow-y-auto">
              {scopeOptions.map((item) => {
                const checked = features.some((entry) => entry.toLowerCase() === item.value.toLowerCase())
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
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300">
                Wells — train ({scope.wells.length - scope.wells.filter((item) => blind.has(item.wellName.toLowerCase())).length}) / blind ({scope.wells.filter((item) => blind.has(item.wellName.toLowerCase())).length})
              </p>
              <button
                type="button"
                onClick={toggleOverride}
                title={overrideBlind ? 'Return to the QC split plan (read-only)' : 'Override the QC split plan manually'}
                className={`flex items-center gap-1 rounded-[6px] border border-elevated px-2 py-0.5 text-[10px] ${overrideBlind ? 'text-amber-300' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {overrideBlind ? <Unlock size={10} /> : <Lock size={10} />}
                {overrideBlind ? 'Manual override active' : splitPlan ? 'Follow QC plan' : 'Manual selection'}
              </button>
            </div>
            {splitPlan && !overrideBlind && (
              <p className="text-[10px] text-slate-500">
                Blind wells inherited from the QC split plan{splitPlan.planId ? ` (${splitPlan.planId})` : ''} — read-only. Flip the switch to override.
              </p>
            )}
            {!splitPlan && (
              <p className="text-[10px] text-slate-500">
                No QC split plan upstream yet — pick the blind wells below. Run QC Audit to get its recommendation.
              </p>
            )}
            {scope.wells.length === 0 && <p className="text-[11px] text-slate-500">No wells in scope yet. Select wells in the Scope node.</p>}
            <div className="max-h-[160px] space-y-1 overflow-y-auto">
              {scope.wells.map((item) => {
                const isBlind = blind.has(item.wellName.toLowerCase())
                const datasets = scope.wellCurves.find((well) => well.wellId === item.wellId)?.datasets ?? []
                return (
                  <div key={item.wellId} className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span className="min-w-0 flex-1 truncate">
                      {item.wellName}
                      {datasets.length > 0 && (
                        <span className="text-slate-500"> · {datasets.map((dataset) => dataset.datasetName).join(', ')}</span>
                      )}
                    </span>
                    <div className="flex overflow-hidden rounded-[6px] border border-elevated">
                      <button
                        type="button"
                        disabled={!manualMode}
                        onClick={() => setBlind(item.wellName, false)}
                        className={`px-2 py-0.5 ${!isBlind ? 'bg-accentColor text-white' : 'text-slate-400'} disabled:cursor-not-allowed disabled:opacity-70`}
                      >
                        Train
                      </button>
                      <button
                        type="button"
                        disabled={!manualMode}
                        onClick={() => setBlind(item.wellName, true)}
                        className={`px-2 py-0.5 ${isBlind ? 'bg-accentColor text-white' : 'text-slate-400'} disabled:cursor-not-allowed disabled:opacity-70`}
                      >
                        Blind
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          {scope.fromRun && scope.wellCurves.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-slate-300">Scope inventory — what Train actually sees</p>
              <div className="max-h-[160px] space-y-1 overflow-y-auto">
                {scope.wellCurves.map((well) => (
                  <div key={well.wellId} className="text-[11px]">
                    <span className="text-slate-200">{well.wellName}</span>
                    {well.datasets.length > 0 && (
                      <span className="text-slate-400"> · {well.datasets.map((dataset) => dataset.datasetName).join(', ')}</span>
                    )}
                    <span className="font-mono text-slate-500"> — {well.curves.join(', ') || 'no curves'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {!scope.fromRun && scope.wells.length > 0 && (
            <p className="text-[11px] text-slate-500">Well names and measurements reflect the Scope configuration. Run the workflow to refresh from live scope output.</p>
          )}
        </>
      )}
    </div>
  )
}
