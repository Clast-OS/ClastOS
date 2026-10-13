import { useDeferredValue, useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { useProjectStore } from '../../../../shared/stores/projectStore'
import { useWorkflowStore } from '../../store'
import { runWorkflow } from '../runWorkflow'
import { VshaleBulkButtons } from './VshaleBulkButtons'
import { VshaleHistoryButtons } from './VshaleHistoryButtons'
import { PhitPreviewRows } from './PhitPreviewRows'
import {
  applyOverrideToRows, clearOverridesForRows, getPhitConfig, mergeRowOverride,
  rowOverrideFromConfig, type PhitRowOverride,
} from './phitConfig'
import { resolvePhitRows } from './resolvePhitRows'
import { useVshaleHistoryHotkeys } from './useVshaleHistoryHotkeys'
import { useRowOverrideHistory } from './useRowOverrideHistory'
import { usePhitStats } from './usePhitStats'

interface Props { workflowId: string; nodeId: string; config: Record<string, unknown> }

export function PhitPropertiesPanel({ workflowId, nodeId, config }: Props) {
  const wells = useProjectStore((s) => s.wells)
  const workflow = useWorkflowStore((s) => s.getWorkflow(workflowId))
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const [running, setRunning] = useState(false)
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const current = getPhitConfig(config)
  const rows = useMemo(() => resolvePhitRows(workflow, nodeId, wells), [nodeId, wells, workflow])
  const filteredRows = useMemo(() => rows.filter((row) => `${row.wellName} ${row.zoneName}`.toLowerCase().includes(deferredQuery)), [deferredQuery, rows])
  const visibleRows = useMemo(() => expanded ? filteredRows : filteredRows.slice(0, 5), [expanded, filteredRows])
  const { byRow } = usePhitStats(visibleRows, current.depthTolerance)
  const patch = (next: Record<string, unknown>) => updateNodeConfig(workflowId, nodeId, { ...config, ...next })
  const history = useRowOverrideHistory(current.row_overrides, (row_overrides) => patch({ row_overrides }), `${workflowId}:${nodeId}`)
  useVshaleHistoryHotkeys(history.undo, history.redo, history.canUndo, history.canRedo)
  const patchRow = (key: string, next: PhitRowOverride) => history.apply(mergeRowOverride(current, key, next))
  const propagateRows = (key: string, next: PhitRowOverride, direction: 'up' | 'down') => {
    const at = filteredRows.findIndex((row) => row.key === key)
    const targets = at < 0 ? [] : (direction === 'up' ? filteredRows.slice(0, at) : filteredRows.slice(at + 1))
    if (!targets.length) return
    history.apply(applyOverrideToRows(current, targets.map((row) => row.key), next))
  }
  const propagateZoneRows = (key: string, next: PhitRowOverride) => {
    const source = rows.find((row) => row.key === key)
    if (!source) return
    const targets = rows.filter((row) => row.zoneName === source.zoneName && row.wellId !== source.wellId)
    if (!targets.length) return
    history.apply(applyOverrideToRows(current, targets.map((row) => row.key), next))
  }
  const filteredKeys = filteredRows.map((row) => row.key)
  const numberInput = 'w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-sm text-slate-200'
  const textInput = 'w-full rounded-[6px] border border-elevated bg-base px-2 py-1 text-sm text-slate-200'
  return <div className="space-y-3 rounded-[6px] border border-elevated bg-base p-3">
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs uppercase tracking-widest text-slate-500">Total Porosity</p>
      <button
        type="button"
        disabled={running}
        onClick={() => {
          setRunning(true)
          void runWorkflow(workflowId, nodeId).finally(() => setRunning(false))
        }}
        className="flex items-center gap-1 rounded-[6px] bg-accentColor px-3 py-1 text-xs text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Play size={12} />
        {running ? 'Running' : 'Run module'}
      </button>
    </div>
    {node?.error && <p className="text-[11px] text-red-400">{node.error}</p>}
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-[11px] text-slate-300"><span>Mud filtrate density (g/cc)</span><input type="number" step="any" value={current.rhoMf} onChange={(e) => { const next = Number(e.target.value); if (Number.isFinite(next)) patch({ rhoMf: next }) }} className={numberInput} /></label>
      <label className="space-y-1 text-[11px] text-slate-300"><span>Depth tolerance</span><input type="number" step="any" value={current.depthTolerance} onChange={(e) => { const next = Number(e.target.value); if (Number.isFinite(next) && next > 0) patch({ depthTolerance: next }) }} className={numberInput} /></label>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-[11px] text-slate-300"><span>Density feature</span><input value={current.densityFeature} onChange={(e) => patch({ densityFeature: e.target.value })} placeholder="bulk_density" className={textInput} /></label>
      <label className="space-y-1 text-[11px] text-slate-300"><span>Neutron feature</span><input value={current.neutronFeature} onChange={(e) => patch({ neutronFeature: e.target.value })} placeholder="neutron_porosity" className={textInput} /></label>
    </div>
    <label className="space-y-1 text-[11px] text-slate-300"><span>Matrix density curve name</span><input value={current.matrixCurveName} onChange={(e) => patch({ matrixCurveName: e.target.value })} placeholder="RHOMA_DN" className={textInput} /></label>
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search wells or zones" className="w-full rounded-[6px] border border-elevated bg-base px-3 py-2 text-sm text-slate-200" />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-slate-500">{visibleRows.length} of {filteredRows.length} rows shown</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <VshaleBulkButtons canApply={filteredKeys.length > 0} canClear={filteredKeys.some((key) => Boolean(current.row_overrides?.[key]))} onApply={() => history.apply(applyOverrideToRows(current, filteredKeys, rowOverrideFromConfig(current)))} onClear={() => history.apply(clearOverridesForRows(current, filteredKeys))} />
        <VshaleHistoryButtons canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} />
        {filteredRows.length > 5 && <button type="button" onClick={() => setExpanded((value) => !value)} className="rounded-[6px] border border-elevated px-3 py-1 text-xs text-slate-300">{expanded ? 'Show less' : `Show all (${filteredRows.length})`}</button>}
      </div>
    </div>
    <div className={expanded ? 'max-h-[360px] overflow-y-auto' : ''}>
      <PhitPreviewRows rows={visibleRows} config={current} stats={byRow} onRowChange={patchRow} onPropagate={propagateRows} onPropagateZone={propagateZoneRows} />
    </div>
  </div>
}
